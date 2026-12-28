/**
 * Copies every collection (documents + indexes) from one MongoDB database to
 * another, e.g. your local database -> MongoDB Atlas, so a team shares the
 * same live data.
 *
 *   node src/scripts/copyDatabase.js <sourceUri> <targetUri>
 *
 * The target collections are REPLACED. Nothing is changed in the source.
 * Pass the URIs on the command line (not stored anywhere).
 */
import mongoose from 'mongoose';

const [sourceUri, targetUri] = process.argv.slice(2);
if (!sourceUri || !targetUri) {
  console.error('Usage: node src/scripts/copyDatabase.js <sourceUri> <targetUri>');
  process.exit(1);
}
if (sourceUri === targetUri) {
  console.error('Source and target are the same database. Aborting.');
  process.exit(1);
}

const run = async () => {
  const src = await mongoose.createConnection(sourceUri).asPromise();
  const dst = await mongoose.createConnection(targetUri).asPromise();
  console.log(`Copying ${src.name} -> ${dst.name}`);

  const collections = await src.db.listCollections({ type: 'collection' }).toArray();
  for (const { name } of collections) {
    if (name.startsWith('system.')) continue;
    const from = src.db.collection(name);
    const to = dst.db.collection(name);

    await to.deleteMany({});
    const docs = await from.find({}).toArray();
    if (docs.length) await to.insertMany(docs, { ordered: false });

    // Recreate indexes (unique, TTL, text) except the default _id index
    for (const idx of await from.indexes()) {
      if (idx.name === '_id_') continue;
      const { key, v, ns, ...options } = idx;
      try {
        await to.createIndex(key, options);
      } catch (err) {
        console.warn(`  index ${name}.${idx.name}: ${err.message}`);
      }
    }
    console.log(`  ${name}: ${docs.length} documents`);
  }

  await src.close();
  await dst.close();
  console.log('Done.');
};

run().catch((err) => {
  console.error('Copy failed:', err.message);
  process.exit(1);
});
