import express, { Request, Response } from 'express';
import { identifyContact } from './routes/identify';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/', (req: Request, res: Response) => {
  res.json({ message: 'Hello, World!' });
});

app.post('/identify', identifyContact);

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
