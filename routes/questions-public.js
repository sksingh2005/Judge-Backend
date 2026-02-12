const { escapeRegex } = require('../utils/regex');

function registerPublicQuestionRoutes(app, { mongoose, Question }) {
    app.get('/api/questions', async (req, res) => {
        try {
            let { company, topic, difficulty, page = 1, limit = 12, search } = req.query;
            const query = { status: 'approved' };

            if (company && typeof company === 'string') {
                company = company.substring(0, 100);
                query.company = { $regex: new RegExp(escapeRegex(company), 'i') };
            }
            if (topic && typeof topic === 'string') {
                topic = topic.substring(0, 50);
                query.topic = { $regex: new RegExp(`^${escapeRegex(topic)}$`, 'i') };
            }
            if (difficulty && typeof difficulty === 'string') {
                difficulty = difficulty.substring(0, 20);
                query.difficulty = { $regex: new RegExp(`^${escapeRegex(difficulty)}$`, 'i') };
            }

            if (search && typeof search === 'string') {
                const searchSanitized = search.substring(0, 100);
                const searchRegex = new RegExp(escapeRegex(searchSanitized), 'i');
                query.$or = [
                    { title: { $regex: searchRegex } },
                    { company: { $regex: searchRegex } }
                ];
            }

            const pageNum = parseInt(page) || 1;
            const limitNum = parseInt(limit) || 12;
            const skip = (pageNum - 1) * limitNum;

            const total = await Question.countDocuments(query);
            const questions = await Question.find(query)
                .sort({ date: -1 })
                .skip(skip)
                .limit(limitNum);

            const formatted = questions.map((q) => ({
                ...q.toObject(),
                id: q._id
            }));

            res.json({
                questions: formatted,
                pagination: {
                    total,
                    page: pageNum,
                    pages: Math.ceil(total / limitNum)
                }
            });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Server Error' });
        }
    });

    app.get('/api/questions/:id', async (req, res) => {
        try {
            const idOrSlug = req.params.id;
            let question;

            if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
                question = await Question.findOne({ _id: idOrSlug, status: 'approved' });
            }

            if (!question) {
                question = await Question.findOne({ slug: idOrSlug, status: 'approved' });
            }

            if (!question) {
                return res.status(404).json({ error: 'Question not found' });
            }

            let currentViews = parseInt(question.views || '0');
            if (Number.isNaN(currentViews)) currentViews = 0;
            question.views = (currentViews + 1).toString();
            await question.save();

            res.json({ ...question.toObject(), id: question._id });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Server Error' });
        }
    });
}

module.exports = { registerPublicQuestionRoutes };
