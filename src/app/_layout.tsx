import { GlassSurface } from '@/components/glass-surface';
import { colors, darkColors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { CallProvider } from '@/providers/call-provider';
import { PresenceProvider } from '@/providers/presence-provider';
import { SecurityProvider } from '@/providers/security-provider';
import { ThemeProvider, useTheme } from '@/providers/theme-provider';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import medium from 'expo-symbols/androidWeights/medium';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

type TableDefinition = {
  name: 'index' | 'map' | 'memories' | 'calendar' | 'more';
  title: string;
  icon: SymbolViewProps['name'];
};

const tabs: TableDefinition[] = [
  {
    name: 'index',
    title: 'Főoldal',
    icon: {
      ios: 'house.fill',
      android: 'home',
      web: 'home',
    },
  },
  {
    name: 'map',
    title: 'Térkép',
    icon: {
      ios: 'map.fill',
      android: 'map',
      web: 'map',
    },
  },
  {
    name: 'memories',
    title: 'Közösségi tér',
    icon: {
      ios: 'person.2.fill',
      android: 'people',
      web: 'people',
    },
  },
  {
    name: 'calendar',
    title: 'Naptár',
    icon: {
      ios: 'calendar',
      android: 'calendar_month',
      web: 'calendar_month',
    },
  },
  {
    name: 'more',
    title: 'Több',
    icon: {
      ios: 'line.3.horizontal',
      android: 'menu',
      web: 'menu',
    },
  },
];

export default function RootLayout() {
  return (
  <ThemeProvider>
    <AuthProvider>
      <CallProvider>
        <PresenceProvider>
          <SecurityProvider>
            <AppNavigator />
          </SecurityProvider>
        </PresenceProvider>
      </CallProvider>
    </AuthProvider>
  </ThemeProvider>
  );
}

function AppNavigator() {
  const { loading, session } = useAuth();
  const { isDark } = useTheme();
  const palette = isDark ? darkColors : colors;

  if (loading) {
    return (
      <View style={styles.loading}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ActivityIndicator color="#3B82F6" size="large" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Tabs
        key={isDark ? 'dark' : 'light'}
        backBehavior="history"
        initialRouteName={session ? 'index' : 'sign-in'}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: palette.background },
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarHideOnKeyboard: true,
          tabBarBackground: () => (
            <GlassSurface
              dark={isDark}
              style={[
                styles.tabBarGlass,
                {
                  backgroundColor: palette.glassBackground,
                  borderColor: palette.glassBorder,
                },
              ]}
            />
          ),
          tabBarStyle: [
            styles.tabBar,
            {
              backgroundColor: 'transparent',
              borderColor: palette.glassBorder,
            },
          ],
          tabBarItemStyle: styles.tabItem,
          tabBarLabelStyle: styles.tabLabel,
        }}
      >
        <Tabs.Protected guard={Boolean(session)}>
          {tabs.map((tab) => (
            <Tabs.Screen
              key={tab.name}
              name={tab.name}
              options={{
                title: tab.title,
                tabBarIcon: ({ color, focused }) => (
                  <View
                    style={[
                      styles.iconContainer,
                      focused && [
                        styles.iconContainerActive,
                        {
                          backgroundColor: isDark ? 'rgba(91, 140, 255, 0.18)' : colors.primarySoft,
                          borderColor: isDark ? 'rgba(91, 140, 255, 0.24)' : 'rgba(47, 107, 255, 0.08)',
                        },
                      ],
                    ]}
                  >
                    <SymbolView
                      name={tab.icon}
                      size={focused ? 25 : 23}
                      tintColor={color}
                      type={focused ? 'hierarchical' : 'monochrome'}
                      weight={{
                        ios: focused ? 'semibold' : 'medium',
                        android: medium,
                      }}
                      style={styles.tabIcon}
                    />
                  </View>
                ),
              }}
            />
          ))}

          <Tabs.Screen
            name="vault"
            options={{
              href: null,
              title: 'Páncélterem',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="documents"
            options={{
              href: null,
              title: 'Dokumentumok',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="create-family"
            options={{
              href: null,
              title: 'Család létrehozása',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="event-details"
            options={{
              href: null,
              title: 'Esemény részletei',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="memory-details"
            options={{
              href: null,
              title: 'Emlék részletei',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="invite-member"
            options={{
              href: null,
              title: 'Új családtag',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="profile"
            options={{
              href: null,
              title: 'Profil',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="notifications"
            options={{
              href: null,
              title: 'Értesítések',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="messages"
            options={{
              href: null,
              title: 'Üzenetek',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="chat-details"
            options={{
              href: null,
              title: 'Beszélgetés',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="call"
            options={{
              href: null,
              title: 'Hívás',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="family-member-profile"
            options={{
              href: null,
              title: 'Családtag profilja',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="live"
            options={{
              href: null,
              title: 'Élő közvetítés',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="favorites"
            options={{            
              href: null,
              title: 'Kedvencek',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen name="family-tree" options={{ href: null, title: 'Családfa', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="medications" options={{ href: null, title: 'Gyógyszerek', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="emergency-contacts" options={{ href: null, title: 'Sürgősségi kapcsolatok', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="safety-card" options={{ href: null, title: 'Sürgősségi kártya', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="reminders" options={{ href: null, title: 'Emlékeztetők', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="tasks" options={{ href: null, title: 'Teendők és bevásárlás', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="location-sharing" options={{ href: null, title: 'Helymegosztás', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="settings" options={{ href: null, title: 'Beállítások', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="privacy" options={{ href: null, title: 'Adatvédelem', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="family-dashboard" options={{ href: null, tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="activity-log" options={{ href: null, title: 'Aktivitásnapló', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="budget" options={{ href: null, title: 'Költségvetés', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="school-children" options={{ href: null, tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="school-calendar" options={{ href: null, title: 'Gyermek naptára', tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen
            name="weekly-summary"
            options={{
              href: null,
              title: 'Heti összefoglaló',
              tabBarStyle: { display: 'none' },
            }}
          />
          <Tabs.Screen
            name="search"
            options={{
              href: null,
              title: 'Családi keresés',
              tabBarStyle: { display: 'none' },
            }}
          />
          <Tabs.Screen
            name="invitations"
            options={{
              href: null,
              title: 'Családi meghívások',
              tabBarStyle: { display: 'none' },
            }}
          />

          <Tabs.Screen
            name="create-event"
            options={{
              href: null,
              title: 'Új esemény',
              tabBarStyle: { display: 'none' },
            }}
          />
        </Tabs.Protected>

        <Tabs.Protected guard={!session}>
          <Tabs.Screen
            name="sign-in"
            options={{
              href: null,
              title: 'Bejelentkezés',
              tabBarStyle: { display: 'none' },
            }}
          />
        </Tabs.Protected>

        <Tabs.Screen
          name="auth/callback"
          options={{
            href: null,
            title: 'E-mail megerősítése',
            tabBarStyle: { display: 'none' },
          }}
        />
      </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  scene: {
    backgroundColor: colors.background,
  },
  tabBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 10,
    height: 68,
    marginHorizontal: 0,
    paddingTop: 6,
    paddingBottom: 8,
    borderWidth: 1,
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#55749C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 14,
  },
  tabBarGlass: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 1,
    borderRadius: 28,
  },
  tabItem: {
    paddingHorizontal: 2,
  },
  tabLabel: {
    marginTop: 2,
    fontSize: 9,
    fontWeight: '800',
  },
  tabIcon: {
    width: 27,
    height: 27,
  },
  iconContainer: {
    width: 44,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
  },
  iconContainerActive: {
    borderWidth: 1,
  },
});
