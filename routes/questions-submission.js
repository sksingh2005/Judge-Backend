const { sanitizeTestCases, sanitizeSnippets } = require('../utils/questionPayload');

function registerQuestionSubmissionRoutes(app, deps) {
    const {
        Question,
        Company,
        CompanyImage,
        cloudinary,
        validator,
        sanitizeString,
        sanitizeText,
        sanitizeDifficulty,
        sanitizeTopic,
        sanitizeSlug
    } = deps;

    app.post('/api/questions', async (req, res) => {
        try {
            let { title, company, topic, difficulty, desc, constraints, snippets, date, img, slug, testCases, images, status } = req.body;

            title = sanitizeString(title, 200);
            company = sanitizeString(company, 100);
            topic = sanitizeTopic(topic);
            difficulty = sanitizeDifficulty(difficulty);
            desc = sanitizeText(desc, 50000);
            constraints = sanitizeText(constraints, 5000);
            slug = slug ? sanitizeSlug(slug) : '';
            img = sanitizeString(img, 50);

            if (images && Array.isArray(images)) {
                if (images.length > 10) {
                    return res.status(400).json({ error: 'Too many images. Maximum 10 allowed.' });
                }
                images = images.filter((item) => typeof item === 'string' && item.length < 20000000);
            } else {
                images = [];
            }

            testCases = sanitizeTestCases(testCases);
            snippets = sanitizeSnippets(snippets);

            const adminSecret = process.env.ADMIN_SECRET;
            const isAdmin = adminSecret && req.headers['x-admin-secret'] === adminSecret;
            if (!isAdmin) {
                status = 'pending';
            }

            const processedImages = [];
            if (images && Array.isArray(images)) {
                for (const image of images) {
                    if (typeof image === 'string' && image.startsWith('data:image')) {
                        try {
                            const uploadRes = await cloudinary.uploader.upload(image, { folder: 'oa_hub_uploads' });
                            processedImages.push(uploadRes.secure_url);
                        } catch (upErr) {
                            console.error('Cloudinary Upload Error:', upErr.message);
                        }
                    } else if (typeof image === 'string' && validator.isURL(image, { protocols: ['https'] })) {
                        processedImages.push(image);
                    }
                }
            }

            if (!title || title.trim() === '') {
                title = `Snapshot Upload ${new Date().toISOString().substring(0, 19).replace('T', ' ')}`;
            }
            if (!desc || desc.trim() === '') desc = 'See attached screenshots for problem description.';
            if (!company || company.trim() === '') company = 'Unknown';
            if (!topic || topic.trim() === '') topic = 'Arrays';
            if (!difficulty || difficulty.trim() === '') difficulty = 'Medium';

            let questionSlug = slug;
            if (!questionSlug && title) {
                questionSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
            }

            const existing = await Question.findOne({ slug: questionSlug });
            if (existing) {
                questionSlug = `${questionSlug}-${Math.floor(Math.random() * 1000)}`;
            }

            const newQuestion = await Question.create({
                slug: questionSlug,
                title,
                company,
                topic,
                difficulty,
                desc,
                constraints: constraints || '',
                snippets: snippets || {},
                testCases: testCases || [],
                date: date || Date.now(),
                img: img || 'bg-gray-800',
                images: processedImages,
                status: status || 'pending',
                views: '0',
                likes: '0%'
            });

            if (processedImages.length > 0 && company && company.toLowerCase() !== 'unknown' && company.trim() !== '') {
                const companyLower = company.toLowerCase().trim();
                const companySlugForImages = companyLower.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

                try {
                    await CompanyImage.findOneAndUpdate(
                        { companySlug: companySlugForImages },
                        {
                            $setOnInsert: { companyName: companyLower, companySlug: companySlugForImages },
                            $push: { imageUrls: { $each: processedImages } }
                        },
                        { upsert: true, new: true }
                    );
                } catch (imgErr) {
                    console.error(`Failed to store company images: ${imgErr.message}`);
                }
            }

            if (newQuestion.status === 'approved' && newQuestion.company && newQuestion.company.trim() !== '' && newQuestion.company.toLowerCase() !== 'unknown') {
                const companyNames = newQuestion.company.split(',').map((c) => c.trim()).filter((c) => c !== '');
                const normalizedCompanyNames = [];

                for (const companyName of companyNames) {
                    const companySlug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
                    let companyDoc = await Company.findOne({ slug: companySlug });

                    if (!companyDoc) {
                        try {
                            companyDoc = await Company.create({
                                name: companyName,
                                slug: companySlug,
                                logo: 'bg-gray-700',
                                subscribers: '0',
                                description: `Questions from ${companyName}`
                            });
                            normalizedCompanyNames.push(companyName);
                        } catch (createErr) {
                            companyDoc = await Company.findOne({ slug: companySlug });
                            if (companyDoc) normalizedCompanyNames.push(companyDoc.name);
                            else normalizedCompanyNames.push(companyName);
                        }
                    } else {
                        normalizedCompanyNames.push(companyDoc.name);
                    }
                }

                if (normalizedCompanyNames.length > 0) {
                    newQuestion.company = normalizedCompanyNames.join(', ');
                    await newQuestion.save();
                }
            }

            res.status(201).json(newQuestion);
        } catch (err) {
            console.error('Submission Error:', err);
            res.status(400).json({ error: 'Invalid data', details: err.message, validation: err.errors });
        }
    });
}

module.exports = { registerQuestionSubmissionRoutes };
