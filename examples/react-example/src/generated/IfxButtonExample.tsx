import { IfxButton } from '@infineon/design-system-react';

export function IfxButtonExample() {
  return (
    <>
      <IfxButton
        type="button"
        ariaLabelText="Button"
        variant="primary"
        size="m"
        target="_blank"
        theme="default"
        download=""
        href=""
        fullWidth={false}
        disabled={false}>
        Button
      </IfxButton>
      <details className="code-details">
        <summary>View Code</summary>
        <pre><code className="language-tsx">{codeString}</code></pre>
      </details>
    </>
  );
}

const codeString = `import { IfxButton } from '@infineon/design-system-react';

export function IfxButtonExample() {
  return (
      <IfxButton
        type="button"
        ariaLabelText="Button"
        variant="primary"
        size="m"
        target="_blank"
        theme="default"
        download=""
        href=""
        fullWidth={false}
        disabled={false}>
        Button
      </IfxButton>
  );
}`;
