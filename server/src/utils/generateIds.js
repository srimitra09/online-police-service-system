import prisma from "../config/prisma.js";

export const generateTrackingId = (prefix) => {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${stamp}-${random}`;
};

export const generateSequentialId = async (prefix, client = prisma) => {
  const year = new Date().getFullYear();
  const key = `${prefix}-${year}`;

  const runIncrement = async (tx) => {
    const seq = await tx.idSequence.upsert({
      where: { key },
      update: { lastValue: { increment: 1 } },
      create: { key, lastValue: 1 }
    });
    return `${prefix}-${year}-${String(seq.lastValue).padStart(6, "0")}`;
  };

  if (client === prisma) {
    return prisma.$transaction((tx) => runIncrement(tx));
  }

  return runIncrement(client);
};
