function createObjectIdValidator(mongoose) {
    return function isValidObjectId(id) {
        return mongoose.Types.ObjectId.isValid(id);
    };
}

module.exports = { createObjectIdValidator };
