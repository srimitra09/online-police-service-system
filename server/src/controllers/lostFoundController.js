import prisma from "../config/prisma.js";
import { serializeLostItem } from "../utils/serialize.js";

export const createItem = async (req, res) => {
  const lostItem = await prisma.lostItem.create({
    data: {
      citizenId: req.user._id,
      itemName: req.body.itemName,
      description: req.body.description,
      itemType: req.body.itemType,
      location: req.body.location,
      date: new Date(req.body.date),
      imageUrl: req.file ? `/uploads/${req.file.filename}` : null
    }
  });

  res.status(201).json({ success: true, lostItem: serializeLostItem(lostItem) });
};

export const searchItems = async (req, res) => {
  const { query = "", itemType = "found" } = req.query;
  const items = await prisma.lostItem.findMany({
    where: {
      itemType,
      OR: query
        ? [
            { itemName: { contains: query } },
            { description: { contains: query } },
            { location: { contains: query } }
          ]
        : undefined
    },
    orderBy: { createdAt: "desc" }
  });

  res.json({ success: true, items: items.map(serializeLostItem) });
};

export const getMyItems = async (req, res) => {
  const items = await prisma.lostItem.findMany({
    where: { citizenId: req.user._id },
    orderBy: { createdAt: "desc" }
  });
  res.json({ success: true, items: items.map(serializeLostItem) });
};
