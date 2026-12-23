import { cleanup } from '@testing-library/react-native';

// Close every rendered screen after each test so pop-up timers stop before Jest shuts down.
afterEach(async () => { await cleanup(); });
