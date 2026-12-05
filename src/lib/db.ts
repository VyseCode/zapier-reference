import mongoose from "mongoose";

type MongooseCache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const globalCache = globalThis as typeof globalThis & { zapierMongoose?: MongooseCache };
const cache = (globalCache.zapierMongoose ??= { conn: null, promise: null });

export async function connectDb() {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/zapier_ref";
    cache.promise = mongoose.connect(uri, { dbName: "zapier_ref", serverSelectionTimeoutMS: 5000 });
  }
  try {
    cache.conn = await cache.promise;
    return cache.conn;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}
