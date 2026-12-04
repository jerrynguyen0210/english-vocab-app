import { Stack } from 'expo-router';
import { TeacherSelectionProvider } from '@/context/teacher-selection';
export const unstable_settings = { anchor: 'index' };

export default function AppLayout() {
  return (
    <TeacherSelectionProvider>
      <Stack>
        <Stack.Screen
          name="index"
          options={{ title: 'Home', headerShown: false }}
        />
        <Stack.Screen
          name="add-word"
          options={{ title: 'Add word', headerShown: false }}
        />
        <Stack.Screen
          name="pte"
          options={{ title: 'PTE', headerShown: false }}
        />
        <Stack.Screen
          name="pte-learn"
          options={{ title: 'PTE Learn', headerShown: false }}
        />
        <Stack.Screen
          name="pte-practice"
          options={{ title: 'PTE Practice', headerShown: false }}
        />
        <Stack.Screen
          name="review-preparation"
          options={{ title: 'Review preparation', headerShown: false }}
        />
        <Stack.Screen
          name="review"
          options={{ title: 'Review', headerShown: false }}
        />
        <Stack.Screen
          name="account"
          options={{ title: 'Account', headerShown: false }}
        />
      </Stack>
    </TeacherSelectionProvider>
  );
}
