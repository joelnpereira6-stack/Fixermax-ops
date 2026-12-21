import { screen } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';

jest.mock('@/session/SessionProvider', () => ({ useMe: () => ({ ...require('@/test/render').fakeMe, role: 'manager', sections: ['jobs'] }) }));
jest.mock('@/api/documents', () => ({ listDocuments: jest.fn(async () => []) }));
import Bills from '../bills';

test('a manager without Bills access sees No access, even by direct link', async () => {
  await renderScreen(<Bills />);
  expect(await screen.findByText('No access')).toBeTruthy();
});
