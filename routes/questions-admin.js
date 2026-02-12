const { sanitizeTestCases, sanitizeSnippets } = require('../utils/questionPayload');

function registerAdminQuestionRoutes(app, deps) {
    const {
        mongoose,
        Question,
        Company,
        cloudinary,
        validator,
        checkAdmin,
        isValidObjectId,
        sanitizeString,
        sanitizeText,
        sanitizeDifficulty,
        sanitizeTopic,
        sanitizeSlug
    } = deps;

    app.get('/api/chintu-1202/questions/:id', async (req, res) => {
        try {
            const id = req.params.id;
            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({ error: 'Invalid ID' });
            }

            const question = await Question.findById(id);
            if (!question) {
                return res.status(404).json({ error: 'Question not found' });
            }

            res.json({ ...question.toObject(), id: question._id });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Server Error' });
        }
    });

    app.put('/api/questions/:id', checkAdmin, async (req, res) => {
        try {
            const id = req.params.id;
            if (!isValidObjectId(id)) {
                return res.status(400).json({ error: 'Invalid question ID format' });
            }

            let { title, company, topic, difficulty, desc, constraints, snippets, img, slug, testCases, images, deletedImages } = req.body;

            title = sanitizeString(title, 200);
            company = sanitizeString(company, 100);
            topic = sanitizeTopic(topic);
            difficulty = sanitizeDifficulty(difficulty);
            desc = sanitizeText(desc, 50000);
            constraints = sanitizeText(constraints, 5000);
            slug = slug ? sanitizeSlug(slug) : undefined;
            img = sanitizeString(img, 50);

            testCases = sanitizeTestCases(testCases);
            snippets = sanitizeSnippets(snippets);

            if (images && Array.isArray(images)) {
                images = images.filter((imageUrl) =>
                    typeof imageUrl === 'string' &&
                    (imageUrl.startsWith('data:image') || validator.isURL(imageUrl, { protocols: ['https'] }))
                ).slice(0, 10);
            }

            if (deletedImages && Array.isArray(deletedImages) && deletedImages.length > 0) {
                for (const imageUrl of deletedImages) {
                    try {
                        const parts = imageUrl.split('/');
                        const filename = parts.pop();
                        const folder = parts.pop();
                        if (folder === 'oa_hub_uploads') {
                            const publicId = `${folder}/${filename.split('.')[0]}`;
                            await cloudinary.uploader.destroy(publicId);
                        }
                    } catch (delErr) {
                        console.error('Image deletion error:', delErr);
                    }
                }
            }

            let processedImages = images || [];
            if (processedImages && Array.isArray(processedImages)) {
                for (let i = 0; i < processedImages.length; i += 1) {
                    if (processedImages[i].startsWith('data:image')) {
                        const uploadRes = await cloudinary.uploader.upload(processedImages[i], {
                            folder: 'oa_hub_uploads'
                        });
                        processedImages[i] = uploadRes.secure_url;
                    }
                }
            }

            const updatedQuestion = await Question.findByIdAndUpdate(
                req.params.id,
                {
                    title,
                    company,
                    topic,
                    difficulty,
                    desc,
                    constraints: constraints || '',
                    snippets: snippets || {},
                    testCases: testCases || [],
                    img: img || 'bg-gray-800',
                    slug,
                    images: processedImages
                },
                { new: true }
            );

            if (!updatedQuestion) {
                return res.status(404).json({ error: 'Question not found' });
            }

            res.json(updatedQuestion);
        } catch (err) {
            console.error(err);
            res.status(400).json({ error: 'Invalid data', details: err.message });
        }
    });

    app.get('/api/chintu-1202/questions', checkAdmin, async (req, res) => {
        try {
            const questions = await Question.find({ status: 'pending' }).sort({ date: -1 });
            const formatted = questions.map((q) => ({
                ...q.toObject(),
                id: q._id
            }));
            res.json(formatted);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Server Error' });
        }
    });

    app.put('/api/chintu-1202/questions/:id/approve', checkAdmin, async (req, res) => {
        try {
            const question = await Question.findById(req.params.id);
            if (!question) {
                return res.status(404).json({ error: 'Question not found' });
            }

            if (question.company && question.company.trim() !== '') {
                const companyNames = question.company.split(',').map((c) => c.trim()).filter((c) => c !== '');
                const normalizedCompanyNames = [];

                for (const companyName of companyNames) {
                    const slug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
                    let companyDoc = await Company.findOne({ slug });

                    if (!companyDoc) {
                        try {
                            companyDoc = await Company.create({
                                name: companyName,
                                slug,
                                logo: 'bg-gray-700',
                                description: `${companyName} interview questions.`
                            });
                            normalizedCompanyNames.push(companyName);
                        } catch (e) {
                            companyDoc = await Company.findOne({ slug });
                            if (companyDoc) normalizedCompanyNames.push(companyDoc.name);
                            else normalizedCompanyNames.push(companyName);
                        }
                    } else {
                        normalizedCompanyNames.push(companyDoc.name);
                    }
                }

                question.company = normalizedCompanyNames.join(', ');
                question.status = 'approved';
                await question.save();
            } else {
                question.status = 'approved';
                await question.save();
            }

            res.json(question);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Server Error' });
        }
    });

    app.delete('/api/chintu-1202/questions/:id', checkAdmin, async (req, res) => {
        try {
            const question = await Question.findByIdAndDelete(req.params.id);

            if (!question) {
                return res.status(404).json({ error: 'Question not found' });
            }

            res.json({ message: 'Question deleted' });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Server Error' });
        }
    });
}

module.exports = { registerAdminQuestionRoutes };
