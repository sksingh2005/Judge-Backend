const { escapeRegex } = require('../utils/regex');

function registerCompanyRoutes(app, { Company, CompanyImage, Question }) {
    app.get('/api/companies/:slug', async (req, res) => {
        try {
            let slug = req.params.slug || '';
            slug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').substring(0, 100);

            if (!slug) {
                return res.status(400).json({ error: 'Invalid company slug' });
            }

            const company = await Company.findOne({ slug });
            if (!company) {
                return res.status(404).json({ error: 'Company not found' });
            }

            const regex = new RegExp(escapeRegex(company.name), 'i');

            const questions = await Question.find({
                company: { $regex: regex },
                status: 'approved'
            }).sort({ date: -1 });

            const formattedQuestions = questions.map((q) => ({ ...q.toObject(), id: q._id }));

            res.json({
                company: { ...company.toObject(), id: company._id },
                questions: formattedQuestions
            });
        } catch (err) {
            console.error('Error in GET /api/companies/:slug:', err);
            res.status(500).json({ error: 'Server Error' });
        }
    });

    app.get('/api/companies', async (req, res) => {
        try {
            const { search, page = 1, limit = 12 } = req.query;
            const query = {};

            if (search && typeof search === 'string') {
                query.name = { $regex: new RegExp(escapeRegex(search), 'i') };
            }

            const pageNum = Math.max(1, parseInt(page) || 1);
            const limitNum = Math.min(50, Math.max(1, parseInt(limit) || 10));
            const skip = (pageNum - 1) * limitNum;

            const total = await Company.countDocuments(query);
            const totalPages = Math.ceil(total / limitNum);

            const companies = await Company.find(query)
                .sort({ name: 1 })
                .skip(skip)
                .limit(limitNum);

            res.json({
                companies,
                pagination: {
                    page: pageNum,
                    limit: limitNum,
                    total,
                    pages: totalPages
                }
            });
        } catch (err) {
            console.error('Error fetching companies:', err);
            res.status(500).json({ error: 'Server Error' });
        }
    });

    app.get('/api/companies/:slug/images', async (req, res) => {
        try {
            let slug = req.params.slug || '';
            slug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').substring(0, 100);

            if (!slug) {
                return res.status(400).json({ error: 'Invalid company slug' });
            }

            const companyImages = await CompanyImage.findOne({ companySlug: slug });

            if (!companyImages) {
                return res.json({
                    company: slug,
                    images: [],
                    count: 0
                });
            }

            res.json({
                company: slug,
                images: companyImages.imageUrls || [],
                count: companyImages.imageUrls ? companyImages.imageUrls.length : 0
            });
        } catch (err) {
            console.error('Error fetching company images:', err);
            res.status(500).json({ error: 'Server Error' });
        }
    });

    app.get('/api/search', async (req, res) => {
        try {
            const { search, limit = 5 } = req.query;
            if (!search || typeof search !== 'string') {
                return res.json([]);
            }

            const limitNum = parseInt(limit) || 5;
            const regex = new RegExp(escapeRegex(search), 'i');

            const [companies, questions] = await Promise.all([
                Company.find({ name: { $regex: regex } }).limit(limitNum).lean(),
                Question.find({
                    $or: [
                        { title: { $regex: regex } },
                        { company: { $regex: regex } }
                    ],
                    status: 'approved'
                }).limit(limitNum).lean()
            ]);

            const companyResults = companies.map((c) => ({
                type: 'company',
                title: c.name,
                slug: c.slug,
                img: c.logo || 'bg-gray-700'
            }));

            const questionResults = questions.map((q) => ({
                type: 'question',
                title: q.title,
                slug: q.slug,
                company: q.company,
                difficulty: q.difficulty
            }));

            const results = [...companyResults, ...questionResults].slice(0, limitNum * 2);
            res.json(results);
        } catch (err) {
            console.error('Search Error:', err);
            res.status(500).json({ error: 'Search failed' });
        }
    });
}

module.exports = { registerCompanyRoutes };
