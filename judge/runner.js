const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const TEMP_DIR = path.join(__dirname, 'temp');
const DOCKER_BIN = process.env.DOCKER_BIN || 'docker';
const CMD_TIMEOUT = Number.parseInt(process.env.JUDGE_CMD_TIMEOUT_MS, 10) || 10000; // 10s max by default
const DOCKER_MEMORY_LIMIT = process.env.JUDGE_DOCKER_MEMORY || '256m';
const DOCKER_CPU_LIMIT = process.env.JUDGE_DOCKER_CPUS || '0.5';

// Ensure temp dir exists
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const IMAGES = {
    cpp: process.env.JUDGE_IMAGE_CPP || 'judge-cpp',
    python: process.env.JUDGE_IMAGE_PYTHON || 'judge-python',
    java: process.env.JUDGE_IMAGE_JAVA || 'judge-java',
    javascript: process.env.JUDGE_IMAGE_JAVASCRIPT || 'node:20.10.0-alpine'
};

const FILE_NAMES = {
    cpp: 'Main.cpp',
    python: 'Main.py',
    java: 'Main.java',
    javascript: 'Main.js'
};

function runDockerCommand(args, options = {}) {
    return new Promise((resolve, reject) => {
        execFile(
            DOCKER_BIN,
            args,
            { timeout: options.timeout, maxBuffer: 2 * 1024 * 1024 },
            (err, stdout, stderr) => {
                const out = stdout ? stdout.toString() : '';
                const errOut = stderr ? stderr.toString() : '';

                if (err) {
                    err.stdout = out;
                    err.stderr = errOut;
                    return reject(err);
                }

                resolve({ stdout: out, stderr: errOut });
            }
        );
    });
}

function isDockerUnavailableError(message) {
    const text = message || '';
    return (
        text.includes('docker: not found') ||
        text.includes("'docker' is not recognized") ||
        text.includes('Is the docker daemon running') ||
        text.includes('docker: command not found') ||
        text.includes('Cannot connect to the Docker daemon') ||
        text.includes('permission denied while trying to connect to the Docker daemon socket')
    );
}

async function runCode(language, code, input) {
    if (!IMAGES[language]) {
        throw new Error(`Language ${language} not supported`);
    }

    const jobId = Date.now() + Math.random().toString(36).substring(7);
    const jobDir = path.join(TEMP_DIR, jobId);
    let containerId = null;

    const cleanup = () => {
        try {
            fs.rmSync(jobDir, { recursive: true, force: true });
        } catch (e) {
            console.error(`Failed to cleanup ${jobDir}:`, e.message);
        }
    };

    try {
        fs.mkdirSync(jobDir, { recursive: true });

        const fileName = FILE_NAMES[language];
        const codePath = path.join(jobDir, fileName);
        const inputPath = path.join(jobDir, 'input.txt');

        fs.writeFileSync(codePath, code);
        fs.writeFileSync(inputPath, input || '');

        const image = IMAGES[language];
        const createArgs = [
            'create',
            '--network',
            'none',
            '--memory',
            DOCKER_MEMORY_LIMIT,
            '--cpus',
            DOCKER_CPU_LIMIT
        ];

        if (language === 'javascript') {
            createArgs.push('-w', '/app', image, 'node', 'Main.js');
        } else {
            createArgs.push(image);
        }

        const createRes = await runDockerCommand(createArgs);
        containerId = createRes.stdout.trim();

        if (!containerId) {
            throw new Error('Failed to create execution container');
        }

        await runDockerCommand(['cp', codePath, `${containerId}:/app/${fileName}`]);
        await runDockerCommand(['cp', inputPath, `${containerId}:/app/input.txt`]);

        let runRes = { stdout: '', stderr: '' };
        let executionError = null;

        try {
            runRes = await runDockerCommand(['start', '-a', containerId], { timeout: CMD_TIMEOUT });
        } catch (err) {
            executionError = err;
            runRes = {
                stdout: err.stdout || '',
                stderr: err.stderr || ''
            };
        }

        const result = {
            stdout: runRes.stdout,
            stderr: runRes.stderr,
            status: 'AC'
        };

        if (executionError) {
            const errorMsg = `${executionError.message || ''}${result.stderr || ''}`;
            if (isDockerUnavailableError(errorMsg)) {
                throw new Error('DockerUnavailable');
            }

            if (executionError.killed) {
                result.status = 'TLE';
                result.stderr += '\nTime Limit Exceeded';
            } else if (result.stdout.includes('Compilation Error')) {
                result.status = 'CE';
            } else {
                result.status = 'RE';
            }
        }

        return result;
    } catch (err) {
        const errorMsg = `${err.message || ''}${err.stderr || ''}`;
        if (isDockerUnavailableError(errorMsg)) {
            throw new Error('DockerUnavailable');
        }
        throw err;
    } finally {
        if (containerId) {
            try {
                await runDockerCommand(['rm', '-f', containerId]);
            } catch (rmErr) {
                console.error(`Failed to remove container ${containerId}:`, rmErr.message);
            }
        }
        cleanup();
    }
}

module.exports = { runCode };
