async function up(db) {
  await db.collection('users').createIndexes([
    { key: { email: 1 }, name: 'email_1', unique: true },
    {
      key: { name: 'text', email: 'text' },
      name: 'name_email_text',
      weights: { name: 10, email: 5 },
    },
    { key: { group_name: 1 }, name: 'group_name_1' },
    { key: { course: 1 }, name: 'course_1' },
    { key: { age: 1 }, name: 'age_1' },
    { key: { created_at: -1 }, name: 'created_at_-1' },
    { key: { deleted_at: 1 }, name: 'deleted_at_1' },
  ]);

  await db.collection('users').updateMany(
    { deleted_at: { $exists: false } },
    { $set: { deleted_at: null } }
  );

  await db.collection('users').updateMany(
    { role: { $exists: false } },
    { $set: { role: 'user' } }
  );
}

module.exports = { up };
