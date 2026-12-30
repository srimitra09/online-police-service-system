import prisma from "../config/prisma.js";
import { emitToUser } from "./socketService.js";
import { serializeNotification } from "../utils/serialize.js";

export const createNotification = async ({ user, title, message, type = "info" }) => {
  const created = await prisma.notification.create({
    data: {
      userId: user,
      title,
      message,
      type
    }
  });
  const serialized = serializeNotification(created);
  emitToUser(user, "notification:new", serialized);
  return created;
};

export const notifyAdmins = async ({ title, message, type = "info" }) => {
  const admins = await prisma.user.findMany({
    where: { role: "admin", isVerified: true },
    select: { id: true }
  });

  return Promise.all(
    admins.map((admin) =>
      createNotification({
        user: admin.id,
        title,
        message,
        type
      })
    )
  );
};
