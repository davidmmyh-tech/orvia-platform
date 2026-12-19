/**
 * Browser-native pickers look different in every browser, ignore the app's language and direction,
 * and cannot be styled. Use the shared components of `@orvistra/ui/app` instead.
 */
const NATIVE = "/^(date|time|month|week|datetime-local|file|color|range)$/i";
const message =
  "No native date, time or file inputs. Use DatePicker, TimePicker or FileDropzone from @orvistra/ui/app (ask before adding another picker).";

export const nativeInputRules = {
  "no-restricted-syntax": [
    "error",
    {
      selector: `JSXOpeningElement[name.name='input'] > JSXAttribute[name.name='type'][value.value=${NATIVE}]`,
      message,
    },
    {
      selector: `JSXOpeningElement[name.name='input'] > JSXAttribute[name.name='type'] > JSXExpressionContainer > Literal[value=${NATIVE}]`,
      message,
    },
    {
      // Any element (input, Input, TextField): passwords go through PasswordField, with its show and hide button.
      selector: "JSXAttribute[name.name='type'][value.value='password']",
      message: "Use PasswordField from @orvistra/ui/app/form-field for passwords.",
    },
  ],
};
