export interface ValidationResult<T = string> {
  valid: boolean;
  error?: string;
  sanitizedValue?: T;
}

export function validateRequiredText(value: string, label: string, min = 2, max = 100): ValidationResult<string> {
  const trimmed = (value || '').trim();
  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }
  if (trimmed.length < min) {
    return { valid: false, error: `${label} must be at least ${min} characters.` };
  }
  if (trimmed.length > max) {
    return { valid: false, error: `${label} cannot exceed ${max} characters.` };
  }
  return { valid: true, sanitizedValue: trimmed };
}

export function validateEmail(email: string): ValidationResult<string> {
  const trimmed = (email || '').trim().toLowerCase();
  if (!trimmed) return { valid: false, error: 'Email address is required.' };
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmed)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  return { valid: true, sanitizedValue: trimmed };
}

export function validatePassword(password: string): ValidationResult<string> {
  if (!password || password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters.' };
  }
  return { valid: true, sanitizedValue: password };
}

export function validatePositiveAmount(amount: number | string, label = 'Amount'): ValidationResult<number> {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (Number.isNaN(num) || !Number.isFinite(num) || num <= 0) {
    return { valid: false, error: `${label} must be greater than 0.` };
  }
  if (num > 100000000) {
    return { valid: false, error: `${label} is too large.` };
  }
  return { valid: true, sanitizedValue: Math.round(num * 100) / 100 };
}

export function validateTimeRange(startTime: string, endTime: string): ValidationResult<boolean> {
  if (!startTime || !endTime) {
    return { valid: false, error: 'Start and end time are required.' };
  }
  if (endTime <= startTime) {
    return { valid: false, error: 'End time must be after start time.' };
  }
  return { valid: true, sanitizedValue: true };
}

export function validatePhone(phone: string): ValidationResult<string> {
  const trimmed = (phone || '').trim();
  if (!trimmed) return { valid: false, error: 'Phone number is required.' };
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 3 || digits.length > 15) {
    return { valid: false, error: 'Please enter a valid phone number.' };
  }
  return { valid: true, sanitizedValue: trimmed };
}

export function validateFileUpload(file: File, maxBytes = 10 * 1024 * 1024): ValidationResult<File> {
  if (!file) return { valid: false, error: 'Please select a file.' };
  if (file.size === 0) return { valid: false, error: 'The selected file is empty.' };
  if (file.size > maxBytes) {
    return { valid: false, error: `File size exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit.` };
  }
  return { valid: true, sanitizedValue: file };
}
