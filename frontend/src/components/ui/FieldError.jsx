/*
 * Message d'erreur accessible affiché sous un champ de formulaire.
 * `id` doit correspondre à l'attribut `aria-describedby` du champ.
 */
export default function FieldError({ id, message, className = "" }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={`mt-1 text-xs font-medium text-red-600 dark:text-red-300 ${className}`.trim()}
    >
      {message}
    </p>
  );
}
