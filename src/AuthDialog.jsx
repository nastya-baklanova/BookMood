import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { authenticate, authMessage } from './account.js';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function AuthDialog({ onSignIn, onClose }) {
  const [registering, setRegistering] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const emailInput = useRef(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [storageError, setStorageError] = useState('');
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.2;

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    setNotice('');
    const nextErrors = {};
    if (!email.trim()) {
      nextErrors.email = 'Введите email.';
    } else if (emailInput.current.validity.typeMismatch) {
      nextErrors.email = 'Введите email в формате name@example.com.';
    }
    if (!password.trim()) nextErrors.password = 'Введите пароль.';
    if (registering && password.length < 8) nextErrors.password = 'Пароль должен содержать не менее 8 символов.';
    setErrors(nextErrors);
    setStorageError('');
    if (Object.keys(nextErrors).length) {
      event.currentTarget.querySelector(nextErrors.email ? '#demo-email' : '#demo-password').focus();
      return;
    }
    setPending(true);
    try {
      const data = await authenticate({ email: email.trim(), password, registering });
      setPassword('');
      if (data.session) onSignIn();
      else setNotice('Проверьте почту: если регистрация доступна, придёт письмо с подтверждением email.');
    } catch (error) {
      setStorageError(authMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open>
      <DialogContent className="review-dialog auth-dialog" showCloseButton={false} asChild
        aria-describedby="demo-description"
        overlay={<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          exit={{ opacity: 0 }} transition={{ duration }} />}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          emailInput.current?.focus();
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => { event.preventDefault(); if (!pending) onClose(); }}>
        <motion.div initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
          animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
          transition={{ duration, ease: 'easeOut' }}>
          <div className="review-heading">
            <DialogTitle>{registering ? 'Регистрация' : 'Вход'}</DialogTitle>
            <Button className="review-close" variant="ghost" size="icon" type="button"
              aria-label="Закрыть" disabled={pending} onClick={onClose}><X aria-hidden="true" /></Button>
          </div>
          <form noValidate onSubmit={submit}>
            <p id="demo-description">Войдите, чтобы сохранять книги, оценки и впечатления в своей библиотеке</p>
            <fieldset disabled={pending} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 16 }}><div className="field">
              <Label htmlFor="demo-email">Email *</Label>
              <Input ref={emailInput} id="demo-email" name="email" type="email"
                required autoComplete="off" value={email}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'demo-email-error demo-hint' : 'demo-hint'}
                onChange={(event) => setEmail(event.target.value)} />
              {errors.email && <p id="demo-email-error" className="form-error" role="alert">{errors.email}</p>}
            </div>
            <div className="field">
              <Label htmlFor="demo-password">Пароль *</Label>
              <Input id="demo-password" name="password" type="password"
                required autoComplete={registering ? 'new-password' : 'current-password'} value={password}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'demo-password-error demo-hint' : 'demo-hint'}
                onChange={(event) => setPassword(event.target.value)} />
              {errors.password && <p id="demo-password-error" className="form-error" role="alert">{errors.password}</p>}
            </div>
            </fieldset>
            <small id="demo-hint">{registering ? 'Не менее 8 символов.' : 'Используйте email и пароль своего аккаунта.'}</small>
            {notice && <p role="status">{notice}</p>}
            {storageError && <p className="form-error" role="alert">{storageError}</p>}
            <div className="actions">
              <Button variant="outline" type="button" disabled={pending} onClick={onClose}>Отмена</Button>
              <Button type="submit" disabled={pending}>{pending ? 'Подождите…' : registering ? 'Зарегистрироваться' : 'Войти'}</Button>
            </div>
            <Button variant="ghost" type="button" disabled={pending} onClick={() => {
              setRegistering(!registering); setErrors({}); setStorageError(''); setNotice(''); setPassword('');
            }}>{registering ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}</Button>
          </form>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
