import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function AuthDialog({ onSignIn, onClose }) {
  const emailInput = useRef(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [storageError, setStorageError] = useState('');
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.2;

  function submit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!email.trim()) {
      nextErrors.email = 'Введите email.';
    } else if (emailInput.current.validity.typeMismatch) {
      nextErrors.email = 'Введите email в формате name@example.com.';
    }
    if (!password.trim()) nextErrors.password = 'Введите пароль.';
    setErrors(nextErrors);
    setStorageError('');
    if (Object.keys(nextErrors).length) {
      event.currentTarget.querySelector(nextErrors.email ? '#demo-email' : '#demo-password').focus();
      return;
    }
    try {
      onSignIn();
      setPassword('');
    } catch {
      setStorageError('Не удалось сохранить демо-сессию. Разрешите локальное хранение данных в браузере и попробуйте снова.');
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
        onEscapeKeyDown={(event) => { event.preventDefault(); onClose(); }}>
        <motion.div initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
          animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
          transition={{ duration, ease: 'easeOut' }}>
          <div className="review-heading">
            <DialogTitle>Демо-вход</DialogTitle>
            <Button className="review-close" variant="ghost" size="icon" type="button"
              aria-label="Закрыть" onClick={onClose}><X aria-hidden="true" /></Button>
          </div>
          <form noValidate onSubmit={submit}>
            <p id="demo-description">Войдите, чтобы сохранять книги, оценки и впечатления в своей библиотеке</p>
            <div className="field">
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
                required autoComplete="off" value={password}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'demo-password-error demo-hint' : 'demo-hint'}
                onChange={(event) => setPassword(event.target.value)} />
              {errors.password && <p id="demo-password-error" className="form-error" role="alert">{errors.password}</p>}
            </div>
            <small id="demo-hint">Для демо-входа подойдут любой корректный email и непустой пароль</small>
            {storageError && <p className="form-error" role="alert">{storageError}</p>}
            <div className="actions">
              <Button variant="outline" type="button" onClick={onClose}>Отмена</Button>
              <Button type="submit">Войти</Button>
            </div>
          </form>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
