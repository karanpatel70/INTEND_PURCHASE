import { Router } from 'express';
import { z } from 'zod';
import { wrap } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { requireLogin } from '../middleware/auth.js';
import { checkLogin, registerUser, googleLogin, newPassword } from '../services/authService.js';
import { prisma, toId } from '../config/prisma.js';
import { env } from '../config/env.js';


//   POST /api/auth/login     { userId, password } -> { token, user }
//   GET  /api/auth/me        the signed-in user (needs the token)
//   POST /api/auth/register  { name, email, dept, desig, req, password, password2 } -> waits for Admin
const router = Router();

const loginSchema = z.object({
  email: z.string().min(1, 'Enter your email.'),
  password: z.string().min(1, 'Enter your password.'),
});
const registerSchema = z.object({
  name: z.string().min(2, 'Enter your name.'),
  email: z.string().optional(),
  signup: z.string().optional(), // ticket from Google sign-in
  dept: z.string().min(1, 'Choose your department.'),
  desig: z.string().optional(),
  req: z.string().optional(),
  password: z.string().optional(),
  password2: z.string().optional(),
}).refine((v) => !v.password || v.password.length >= 6, { message: 'Choose a password of at least 6 characters, or leave both empty.' })
  .refine((v) => (v.password || '') === (v.password2 || ''), { message: 'The two passwords do not match.' });

router.post('/login', validate(loginSchema), wrap(async (req, res) => {
    res.json(await checkLogin(req.body.email, req.body.password));
}));

router.get('/me', requireLogin, (req, res) => res.json(req.user));

//   GET  /api/auth/config           { googleClientId } (empty = Google sign-in is off)
//   POST /api/auth/google           { credential } -> { token, user } or { needsRegister, signup, email, name }
//   POST /api/auth/password/reset   a new approval password is emailed to the signed-in user
router.get('/config', (req, res) => res.json({ googleClientId: env.googleClientId, domain: env.allowedDomain }));

router.post('/google', wrap(async (req, res) => {
  res.json(await googleLogin(req.body && req.body.credential));
}));

router.post('/password/reset', requireLogin, wrap(async (req, res) => {
  const row = await prisma.user.findUnique({ where: { id: toId(req.user.id) } });
  res.json(await newPassword(row));
}));

router.post('/register', validate(registerSchema), wrap(async (req, res) => {
  res.json(await registerUser(req.body));
}));

export default router;
