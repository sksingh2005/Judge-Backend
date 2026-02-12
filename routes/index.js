const { registerCoreRoutes } = require('./core');
const { registerQuestionRoutes } = require('./questions');
const { registerExecuteRoute } = require('./execute');

function registerRoutes(app, deps) {
    registerCoreRoutes(app, deps);
    registerQuestionRoutes(app, deps);
    registerExecuteRoute(app, deps);
}

module.exports = { registerRoutes };
