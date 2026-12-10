import { Ionicons } from '@expo/vector-icons';
import { Link, Tabs } from 'expo-router';
import { Pressable } from 'react-native';
import { useTheme } from '../../src/theme';

export default function TabsLayout() {
  const theme = useTheme();

  const addButton = () => (
    <Link href="/transaction" asChild>
      <Pressable accessibilityLabel="New transaction" hitSlop={10} style={{ marginRight: 16 }}>
        <Ionicons name="add-circle" size={30} color={theme.primary} />
      </Pressable>
    </Link>
  );

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.card },
        headerTitleStyle: { fontWeight: '700' },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.border },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        sceneStyle: { backgroundColor: theme.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          headerRight: addButton,
          tabBarIcon: ({ color, size }) => <Ionicons name="pie-chart" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Transactions',
          headerRight: addButton,
          tabBarIcon: ({ color, size }) => <Ionicons name="list" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Ionicons name="settings" color={color as string} size={size} />,
        }}
      />
    </Tabs>
  );
}
