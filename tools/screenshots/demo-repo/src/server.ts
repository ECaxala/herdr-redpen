import express from "express";
import { login } from "./routes/login";

const app = express();
app.use(express.json());
app.use(login);
app.listen(Number(process.env.PORT ?? 4000));
