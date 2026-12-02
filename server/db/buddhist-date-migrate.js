const db = require('./index');
const { runBuddhistDateMigration } = require('./migrations/normalize-buddhist-dates');

const result = runBuddhistDateMigration(db);
if (!result.skipped) console.info('[database] Buddhist Era date repair completed:', JSON.stringify(result));
module.exports = result;
