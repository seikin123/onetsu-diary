import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// globals を使わないので、RTL の自動の後片づけが働かない。テストごとに描いた DOM を片づける
afterEach(() => {
  cleanup();
});
