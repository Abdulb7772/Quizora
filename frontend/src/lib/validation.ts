import * as Yup from "yup";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const namePattern = /^[\p{L}][\p{L}\s.'-]*$/u;
const passwordMax = 128;

export const emailField = Yup.string()
  .trim()
  .max(254, "Email must be 254 characters or less.")
  .matches(emailPattern, "Enter a valid email address.")
  .required("Email is required.");

export const optionalEmailField = Yup.string()
  .trim()
  .max(254, "Email must be 254 characters or less.")
  .test(
    "email",
    "Enter a valid email address.",
    (value) => !value || emailPattern.test(value),
  );

export const loginPasswordField = Yup.string()
  .min(8, "Password must be at least 8 characters.")
  .max(passwordMax, "Password must be 128 characters or less.")
  .required("Password is required.");

export const passwordField = Yup.string()
  .min(8, "Password must be at least 8 characters.")
  .max(passwordMax, "Password must be 128 characters or less.")
  .matches(/[A-Za-z]/, "Password must include at least one letter.")
  .matches(/\d/, "Password must include at least one number.")
  .required("Password is required.");

export const optionalPasswordField = Yup.string()
  .max(passwordMax, "Password must be 128 characters or less.")
  .test(
    "password",
    "Use at least 8 characters with a letter and a number.",
    (value) =>
      !value ||
      (value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value)),
  );

export const nameField = Yup.string()
  .trim()
  .min(2, "Name must be at least 2 characters.")
  .max(100, "Name must be 100 characters or less.")
  .matches(
    namePattern,
    "Use letters, spaces, apostrophes, periods, or hyphens only.",
  )
  .required("Name is required.");

export function textField(label: string, max: number, min = 1) {
  return Yup.string()
    .trim()
    .min(
      min,
      `${label} must be at least ${min} character${min === 1 ? "" : "s"}.`,
    )
    .max(max, `${label} must be ${max} characters or less.`)
    .required(`${label} is required.`);
}

export const statusField = Yup.string()
  .oneOf(["active", "inactive"], "Choose a valid status.")
  .required("Status is required.");
