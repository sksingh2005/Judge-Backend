const { registerPublicQuestionRoutes } = require('./questions-public');
const { registerCompanyRoutes } = require('./companies');
const { registerQuestionSubmissionRoutes } = require('./questions-submission');
const { registerAdminQuestionRoutes } = require('./questions-admin');

function registerQuestionRoutes(app, deps) {
    registerPublicQuestionRoutes(app, deps);
    registerCompanyRoutes(app, deps);
    registerQuestionSubmissionRoutes(app, deps);
    registerAdminQuestionRoutes(app, deps);
}

module.exports = { registerQuestionRoutes };
