function registerCoreRoutes(app, { Feedback, cloudinary, groq }) {
    app.get('/health', async (req, res) => {
        res.json({ message: 'Server is running' });
    });

    app.post('/api/feedback', async (req, res) => {
        try {
            const { rating, pros, cons, suggestions } = req.body;
            const ratingNum = parseInt(rating);
            if (Number.isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
                return res.status(400).json({ error: 'Rating must be between 1 and 5' });
            }

            const sanitizedPros = typeof pros === 'string' ? pros.trim().substring(0, 2000) : '';
            const sanitizedCons = typeof cons === 'string' ? cons.trim().substring(0, 2000) : '';
            const sanitizedSuggestions = typeof suggestions === 'string' ? suggestions.trim().substring(0, 2000) : '';

            const userAgent = req.headers['user-agent'] || '';
            const ipAddress = req.ip || req.headers['x-forwarded-for'] || '';

            const feedback = await Feedback.create({
                rating: ratingNum,
                pros: sanitizedPros,
                cons: sanitizedCons,
                suggestions: sanitizedSuggestions,
                userAgent: userAgent.substring(0, 500),
                ipAddress: ipAddress.substring(0, 50)
            });

            console.log(`[Feedback] New feedback submitted: Rating ${ratingNum}/5`);
            res.status(201).json({
                success: true,
                message: 'Feedback submitted successfully',
                id: feedback._id
            });
        } catch (err) {
            console.error('Feedback submission error:', err);
            res.status(500).json({ error: 'Failed to submit feedback' });
        }
    });

    app.post('/api/upload/image', async (req, res) => {
        try {
            const { image } = req.body;

            if (!image || typeof image !== 'string') {
                return res.status(400).json({ error: 'No image provided' });
            }

            if (!image.startsWith('data:image/')) {
                return res.status(400).json({ error: 'Invalid image format. Must be base64 encoded.' });
            }

            if (image.length > 27000000) {
                return res.status(400).json({ error: 'Image too large. Maximum 20MB allowed.' });
            }

            const uploadRes = await cloudinary.uploader.upload(image, {
                folder: 'oa_hub_uploads',
                resource_type: 'auto'
            });

            res.json({ url: uploadRes.secure_url });
        } catch (error) {
            console.error('Image upload error:', error);
            res.status(500).json({ error: 'Failed to upload image', details: error.message });
        }
    });

    app.post('/api/chintu-1202/extract/image', async (req, res) => {
        try {
            if (!groq) {
                return res.status(503).json({ error: 'AI Service Unconfigured (Missing API Key)' });
            }

            const { image, images } = req.body;
            const imageList = images || (image ? [image] : []);

            if (imageList.length === 0) {
                return res.status(400).json({
                    error: `DEBUG_ERR: No content received. Type: ${typeof req.body}. Keys: [${Object.keys(req.body).join(', ')}]. CT: ${req.get('Content-Type')} CL: ${req.get('Content-Length')}`
                });
            }

            const prompt = `You are a coding question parser. Extract the coding problem from the image(s) into valid JSON.

REQUIRED FIELDS:
- title: String (The main problem title)
- desc: String (The FULL problem description in Markdown. Include headers like '### Problem', '### Input', '### Output'. Do NOT skip details.)
- constraints: String (Bullet points of mathematical constraints e.g., '- 1 <= n <= 100')
- company: String (Inferred from UI or 'Unknown')
- topic: String (One of: Arrays, Strings, LinkedList, Trees, Graphs, DP, Heaps, Backtracking, System Design, Other)
- difficulty: String (Easy, Medium, or Hard)
- testCases: Array of Objects [{input: [], output: any}]
- snippets: Object { cpp: String, java: String, python: String, javascript: String }

CRITICAL - READ EXAMPLES SECTION CAREFULLY:
1. Look at "Example 1:", "Example 2:", etc. in the image
2. COPY the Input and Output values EXACTLY as shown - preserve all commas between numbers
3. If the image shows "Input: nums = [10,9,2,5,3,7,101,18]", your testCase input should be [[10,9,2,5,3,7,101,18]]
4. DO NOT concatenate numbers - if you see "10, 9, 2" those are THREE separate values: 10, 9, and 2
5. Each comma in the image represents a separator between array elements

CORRECT FORMAT:
- Image shows "nums = [10,9,2,5,3,7,101,18]" → testCase: {"input": [[10,9,2,5,3,7,101,18]], "output": 4}
- Image shows "nums = [2,7,11,15], target = 9" → testCase: {"input": [[2,7,11,15], 9], "output": [0,1]}
- Image shows "s = \"hello\"" → testCase: {"input": ["hello"], "output": "olleh"}

WRONG (DO NOT DO THIS):
- Concatenating: [10,9,2,5] as [109,2,5] or [10925] - THIS IS WRONG
- Each number separated by comma is an INDIVIDUAL element`;

            const limitedImages = imageList.slice(0, 4);
            const contentArray = [
                {
                    type: 'text',
                    text: `${prompt}\n\nIMPORTANT: You are provided with ${limitedImages.length} images. They may be SCREENSHOTS of the SAME problem. They might be OUT OF ORDER (e.g. Image 2 might be the start, and Image 1 the end). INTELLIGENTLY STITCH the content together to form a single coherent problem description. If text is cut off in one image, look for the continuation in another.`
                }
            ];

            limitedImages.forEach((img) => {
                contentArray.push({ type: 'image_url', image_url: { url: img } });
            });

            let mergedJson = {
                title: '',
                desc: '',
                constraints: '',
                company: '',
                topic: '',
                difficulty: '',
                testCases: [],
                snippets: {}
            };

            let success = false;
            let attempts = 0;
            const errorLog = [];

            while (!success && attempts < 2) {
                try {
                    const completion = await groq.chat.completions.create({
                        model: 'meta-llama/llama-4-scout-17b-16e-instruct',
                        messages: [{ role: 'user', content: contentArray }],
                        temperature: 0.1,
                        max_tokens: 3000,
                        top_p: 1,
                        stream: false,
                        response_format: { type: 'json_object' }
                    });

                    let result = completion.choices[0].message.content.trim();
                    const firstBrace = result.indexOf('{');
                    const lastBrace = result.lastIndexOf('}');

                    if (firstBrace !== -1 && lastBrace !== -1) {
                        result = result.substring(firstBrace, lastBrace + 1);
                        mergedJson = JSON.parse(result);
                    }
                    success = true;
                } catch (innerErr) {
                    attempts += 1;
                    if (attempts < 2) {
                        await new Promise((r) => setTimeout(r, 2000));
                    } else {
                        errorLog.push(`Batch Failed: ${innerErr.message}`);
                    }
                }
            }

            if (!mergedJson.title || mergedJson.title.trim().length === 0) mergedJson.title = 'Untitled Scanned Scene';
            if (!mergedJson.company) mergedJson.company = 'Unknown';

            const validTopics = ['Arrays', 'Strings', 'Arrays/Strings', 'Matrix', 'LinkedList', 'Trees', 'Graphs', 'DP', 'System Design', 'Heaps', 'Backtracking', 'Other'];
            let topic = (mergedJson.topic || 'Arrays').trim();

            if (topic === 'String') topic = 'Strings';
            if (topic === 'Linked List') topic = 'LinkedList';
            if (topic === 'Dynamic Programming') topic = 'DP';
            if (!validTopics.includes(topic)) topic = 'Other';
            mergedJson.topic = topic;

            if (!mergedJson.difficulty) mergedJson.difficulty = 'Medium';

            if (errorLog.length > 0) {
                mergedJson.desc += `\n\n**Debug Errors:**\n${errorLog.join('\n')}`;
            }

            if (mergedJson.constraints) {
                if (!mergedJson.constraints.trim().startsWith('-') && !mergedJson.constraints.trim().startsWith('*')) {
                    mergedJson.constraints = '- ' + mergedJson.constraints;
                }

                mergedJson.constraints = mergedJson.constraints
                    .replace(/(\d+)\s+(?=\d+\s*<)/g, '$1\n- ')
                    .replace(/(\W)\s+(?=\d+\s*<)/g, '$1\n- ')
                    .replace(/\n(?=[^-])/g, '\n- ');

                const constraintLines = mergedJson.constraints.split('\n');
                const validLines = constraintLines.filter((line) => {
                    const clean = line.replace(/^- /, '').trim();
                    const isMath = /[<>=]/.test(clean);
                    const isShortAndNumbered = clean.length < 80 && /\d/.test(clean);
                    return isMath || isShortAndNumbered;
                });
                mergedJson.constraints = validLines.join('\n');
            }

            res.json(mergedJson);
        } catch (err) {
            console.error('AI Extraction Error:', err);
            res.status(200).json({
                title: `Extraction Failed - Manual Edit Required ${new Date().toISOString()}`,
                desc: 'AI Extraction Failed. Please enter manually.',
                company: 'Unknown',
                topic: 'Arrays',
                difficulty: 'Medium',
                testCases: [],
                constraints: ''
            });
        }
    });
}

module.exports = { registerCoreRoutes };
