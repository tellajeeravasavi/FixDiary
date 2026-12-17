import "dotenv/config";
import app from "./app.js";
import { connectToDatabase } from "./config/db.js";

const port = Number(process.env.PORT) || 5000;

await connectToDatabase(process.env.MONGODB_URI);
app.listen(port, () => {
  console.log(`FixDiary API listening on port ${port}`);
});
