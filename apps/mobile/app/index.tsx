import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.badge}>MVP Workspace Initialized</Text>
      <Text style={styles.title}>Quick Pick Mobile</Text>
      <Text style={styles.subtitle}>
        Select an experience below to preview the Customer or Merchant route structure.
      </Text>

      <Link href="/(customer)" asChild>
        <Pressable style={styles.card}>
          <Text style={styles.cardTitle}>Customer Experience</Text>
          <Text style={styles.cardText}>
            Nearby shops via geolocation, live inventory, pre-orders, and pickup pass.
          </Text>
        </Pressable>
      </Link>

      <Link href="/(merchant)" asChild>
        <Pressable style={styles.card}>
          <Text style={styles.cardTitle}>Merchant Experience</Text>
          <Text style={styles.cardText}>
            Incoming order queue, preparation updates, pickup verification, and stock toggle.
          </Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 24,
    justifyContent: 'center',
    gap: 16,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#ECFDF5',
    color: '#047857',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 15,
    color: '#475569',
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 18,
    gap: 6,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#0F172A',
  },
  cardText: {
    fontSize: 14,
    color: '#475569',
  },
});
