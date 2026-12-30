import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { serializeUser } from "../utils/serialize.js";

export const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401);
    throw new Error("Not authorized");
  }

  const token = authHeader.split(" ")[1];
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await prisma.user.findUnique({
    where: { id: decoded.id }
  });

  if (!user) {
    res.status(401);
    throw new Error("User no longer exists");
  }

  req.user = serializeUser(user);

  next();
};

export const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    res.status(403);
    throw new Error("Forbidden");
  }

  next();
};
