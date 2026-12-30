import prisma from "../config/prisma.js";
import { serializeNotification } from "../utils/serialize.js";

export const getMyNotifications = async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user._id },
    orderBy: { createdAt: "desc" }
  });
  res.json({ success: true, notifications: notifications.map(serializeNotification) });
};

export const markAsRead = async (req, res) => {
  const notification = await prisma.notification.findFirst({
    where: { id: req.params.id, userId: req.user._id }
  });

  if (!notification) {
    res.status(404);
    throw new Error("Notification not found");
  }

  const updated = await prisma.notification.update({
    where: { id: notification.id },
    data: { isRead: true }
  });

  res.json({ success: true, notification: serializeNotification(updated) });
};
