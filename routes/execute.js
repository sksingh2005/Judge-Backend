const rateLimit = require('express-rate-limit');
const Question = require('../models/Question');
const { runCode } = require('../judge/runner');
const { generateDriver, generatePythonDriver } = require('../judge/drivers');
const { references } = require('../judge/references');

const ALLOWED_LANGUAGES = ['cpp', 'python', 'java', 'javascript'];
const MAX_CODE_SIZE = 100000;
const EXECUTE_RATE_LIMIT_WINDOW_MS = Number.parseInt(process.env.EXECUTE_RATE_LIMIT_WINDOW_MS, 10) || 60 * 1000;
const EXECUTE_RATE_LIMIT_MAX = Number.parseInt(process.env.EXECUTE_RATE_LIMIT_MAX, 10) || 30;
const executeLimiter = rateLimit({
    windowMs: EXECUTE_RATE_LIMIT_WINDOW_MS,
    max: EXECUTE_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        res.status(429).json({
            status: 'execution_busy',
            logs: ['> Too many execution requests from this client. Please retry shortly.']
        });
    }
});

function buildResultLogs(userResult) {
    const logs = userResult.stdout.split('\n').filter((line) => line.trim());
    if (userResult.stderr) logs.push(`STDERR: ${userResult.stderr} `);
    return logs;
}

function inferStatus(userResult) {
    if (userResult.status === 'TLE') return 'time_limit_exceeded';
    if (userResult.status === 'CE') return 'compilation_error';
    if (userResult.status === 'RE') return 'runtime_error';
    if (userResult.stdout.includes('VERDICT: ACCEPTED')) return 'accepted';
    if (userResult.stdout.includes('VERDICT: CUSTOM RUN COMPLETE')) return 'custom_run_complete';
    return 'wrong_answer';
}

async function analyzeComplexity({ groq, language, code, status }) {
    if (!groq || status !== 'accepted') return null;

    try {
        const completion = await groq.chat.completions.create({
            model: 'llama-3.1-8b-instant',
            messages: [
                {
                    role: 'system',
                    content: "You are a Big O notation expert. Analyze the given code and return ONLY a JSON object with keys: 'time' (string, e.g. 'O(n)'), 'space' (string, e.g. 'O(1)'), and 'explanation' (string, minimal 1-2 sentences)."
                },
                {
                    role: 'user',
                    content: `Analyze this ${language} code:\n\n${code}`
                }
            ],
            temperature: 0.1,
            max_tokens: 150,
            response_format: { type: 'json_object' }
        });

        return JSON.parse(completion.choices[0].message.content);
    } catch (error) {
        console.error('AI Analysis Failed:', error.message);
        return null;
    }
}

function resolveTestCases(question, customInput) {
    if (Array.isArray(customInput)) {
        return {
            isCustomRun: true,
            testCases: [{ input: customInput, output: null }]
        };
    }

    const testCases = question.testCases || [];
    return { isCustomRun: false, testCases };
}

function compareWithReference({ logs, refResult }) {
    if (!refResult || !refResult.stdout) {
        return { logs, matched: null };
    }

    const refResultLine = refResult.stdout.split('\n').find((line) => line.includes('Result: '));
    if (!refResultLine) {
        return { logs, matched: null };
    }

    const expectedOutput = refResultLine.split('Result: ')[1].trim();
    const userResultLine = logs.find((line) => line.includes('Result: '));
    const userOutput = userResultLine ? userResultLine.split('Result: ')[1].trim() : null;

    logs.push(`Expected: ${expectedOutput}`);
    const matched = userOutput === expectedOutput;
    if (matched) logs.push('VERDICT: ACCEPTED (Matches Reference)');
    else logs.push('VERDICT: WRONG ANSWER (Mismatch)');

    return { logs, matched };
}

function registerExecuteRoute(app, { groq, isValidObjectId }) {
    app.post('/api/execute', executeLimiter, async (req, res) => {
        let { code, language, questionId, customInput } = req.body;

        try {
            if (!language || typeof language !== 'string' || !ALLOWED_LANGUAGES.includes(language)) {
                return res.json({ status: 'error', logs: ['> Invalid or unsupported language.'] });
            }

            if (!code || typeof code !== 'string') {
                return res.json({ status: 'error', logs: ['> No code provided.'] });
            }

            if (code.length > MAX_CODE_SIZE) {
                return res.json({ status: 'error', logs: ['> Code too long. Maximum 100KB allowed.'] });
            }

            if (!questionId || !isValidObjectId(questionId)) {
                return res.json({ status: 'error', logs: ['> Invalid question ID.'] });
            }

            const question = await Question.findById(questionId);
            if (!question) {
                return res.json({ status: 'error', logs: ['> Question not found.'] });
            }

            if (question.topic === 'System Design') {
                return res.json({
                    status: 'accepted',
                    logs: ['> System Design questions are architectural.', '> No automated tests available.', 'VERDICT: SUBMITTED']
                });
            }

            const { isCustomRun, testCases } = resolveTestCases(question, customInput);
            if (!testCases || testCases.length === 0) {
                return res.json({
                    status: 'error',
                    logs: ['> No test cases configured for this question.', '> Execution passed trivially (0/0), but this is likely an error.']
                });
            }

            let fullSource = '';
            try {
                fullSource = generateDriver(language, code, testCases);
            } catch (error) {
                return res.json({ status: 'error', logs: [`Error generating ${language} driver: ${error.message}`] });
            }

            const userResultPromise = runCode(language, fullSource, '');
            let referenceResultPromise = Promise.resolve(null);

            if (isCustomRun && references[question.title]) {
                const refDriver = generatePythonDriver(references[question.title], testCases);
                referenceResultPromise = runCode('python', refDriver, '');
            }

            const [userResult, refResult] = await Promise.all([userResultPromise, referenceResultPromise]);

            const logs = buildResultLogs(userResult);
            let status = inferStatus(userResult);

            const refCompare = compareWithReference({ logs, refResult });
            if (refCompare.matched === true) status = 'accepted';
            if (refCompare.matched === false) status = 'wrong_answer';

            const analysis = await analyzeComplexity({ groq, language, code, status });
            return res.json({ status, logs: refCompare.logs, analysis });
        } catch (error) {
            console.error('Execution API Error:', error);
            if (error.message === 'DockerUnavailable') {
                return res.json({ status: 'execution_unavailable', logs: ['> Execution environment unavailable (Render/Docker missing).'] });
            }
            if (error.message === 'JudgeQueueFull') {
                return res.json({ status: 'execution_busy', logs: ['> Execution queue is full. Please retry shortly.'] });
            }
            return res.json({ status: 'error', logs: ['> Internal Server Error'] });
        }
    });
}

module.exports = { registerExecuteRoute };
