import express from "express";
import authRouter from "./routes/auth.js";
import fixesRouter from "./routes/fixes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(express.json({ limit: "10kb" }));
app.use("/api/auth", authRouter);
app.use("/api/fixes", fixesRouter);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
