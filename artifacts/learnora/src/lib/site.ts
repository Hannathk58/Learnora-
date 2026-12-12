/**
 * Owner settings. Change the values below (or set the VITE_* variables) to put
 * your own contact details on the site. They appear in the "Contact us" section.
 */
const env = import.meta.env as Record<string, string | undefined>;

export const basePath = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');

export const SITE = {
  name: 'Class Avenue',
  phone: env.VITE_CONTACT_PHONE || '+91 90000 00000',
  email: env.VITE_CONTACT_EMAIL || 'classavenue.contact@gmail.com',
  // WhatsApp number: digits only, with country code (e.g. 919000000000)
  whatsapp: env.VITE_CONTACT_WHATSAPP || '919000000000',
  // Instagram handle without the @
  instagram: env.VITE_CONTACT_INSTAGRAM || '',
  // Teaching hours a tutor needs to earn the Experience Certificate
  certificateHours: 100,
};

export const contactLinks = {
  phone: `tel:${SITE.phone.replace(/[^+\d]/g, '')}`,
  email: `mailto:${SITE.email}`,
  whatsapp: `https://wa.me/${SITE.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hi Class Avenue, I need some help.')}`,
  instagram: `https://instagram.com/${SITE.instagram.replace(/^@/, '')}`,
};

export const LEVELS = ['Primary school', 'Middle school', 'Secondary school', 'Higher secondary', 'Undergraduate', 'Adult learning', 'Beginner'];

export const roleLabel = (role?: string) =>
  role === 'tutor' ? 'Tutor' : role === 'parent' ? 'Parent / Guardian' : role === 'student' ? 'Student' : '';

export const fmtDate = (value: string | Date) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
