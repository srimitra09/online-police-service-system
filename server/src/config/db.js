import prisma from "./prisma.js";

const connectDB = async () => {
  await prisma.$connect();
  console.log("SQLite connected");
};

export default connectDB;
