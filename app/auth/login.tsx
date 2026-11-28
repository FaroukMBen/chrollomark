import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppLogo } from '@/components/ui/app-logo';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/store/AuthContext';
import { useToast } from '@/store/ToastContext';

export default function LoginScreen() {
  const { login } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      showToast({ message: 'Please fill in all fields', type: 'error' });
      return;
    }
    setIsLoading(true);
    try {
      await login(email.trim(), password);
      router.dismissAll();
    } catch (error: any) {
      showToast({ message: error.message || 'Login failed', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.innerColumn}>
            {/* ─── IDENTITY BENTO BOX ─── */}
            <View
              style={[
                styles.brutalCard,
                { backgroundColor: surface.deckSurface, borderColor: surface.border, shadowColor: surface.cardSlab },
              ]}>
              <View style={[styles.topBar, { borderBottomColor: surface.border }]}>
                <View style={styles.brandCell}>
                  <View style={[styles.brandDot, { backgroundColor: MatureTones.plum.highlight }]} />
                  <Text style={[styles.brandLabel, { color: surface.inkMuted }]}>CHROLLOMARK · SIGN IN</Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[styles.closeCell, { backgroundColor: surface.blockElevated, borderLeftColor: surface.border }]}
                  onPress={() => router.back()}>
                  <IconSymbol name="xmark" size={16} color={surface.ink} />
                </TouchableOpacity>
              </View>

              <View style={[styles.heroCell, { backgroundColor: MatureTones.plum.base }]}>
                <AppLogo size={64} />
                <Text style={styles.title}>Welcome Back</Text>
                <Text style={[styles.subtitle, { color: MatureTones.plum.text }]}>
                  Sign in to continue tracking your library
                </Text>
              </View>
            </View>

            {/* ─── FORM BENTO BOX ─── */}
            <View
              style={[
                styles.brutalCard,
                { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
              ]}>
              <View style={[styles.fieldCell, { borderBottomColor: surface.border }]}>
                <Text style={[styles.inputLabel, { color: surface.inkMuted }]}>EMAIL</Text>
                <View
                  style={[
                    styles.inputContainer,
                    { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                  ]}>
                  <IconSymbol name="envelope.fill" size={16} color={surface.inkMuted} />
                  <TextInput
                    style={[styles.input, { color: surface.ink }]}
                    placeholder="you@example.com"
                    placeholderTextColor={surface.inkDim}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              <View style={[styles.fieldCell, { borderBottomColor: surface.border }]}>
                <Text style={[styles.inputLabel, { color: surface.inkMuted }]}>PASSWORD</Text>
                <View
                  style={[
                    styles.inputContainer,
                    { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                  ]}>
                  <IconSymbol name="lock.fill" size={16} color={surface.inkMuted} />
                  <TextInput
                    style={[styles.input, { color: surface.ink }]}
                    placeholder="••••••••"
                    placeholderTextColor={surface.inkDim}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
                    <IconSymbol
                      name={showPassword ? 'eye.slash.fill' : 'eye.fill'}
                      size={17}
                      color={surface.inkMuted}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.submitBar,
                  { backgroundColor: MatureTones.plum.highlight },
                  isLoading && styles.buttonDisabled,
                ]}
                onPress={handleLogin}
                disabled={isLoading}
                activeOpacity={0.85}>
                {isLoading ? (
                  <ActivityIndicator color="#fff5ff" size="small" />
                ) : (
                  <>
                    <Text style={styles.submitText}>Sign In</Text>
                    <IconSymbol name="arrow.right" size={15} color="#fff5ff" />
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* ─── SWITCH MODE BENTO BAR ─── */}
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.brutalCard,
                { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
              ]}
              onPress={() => {
                router.back();
                setTimeout(() => router.push('/auth/register'), 100);
              }}>
              <View style={styles.switchRow}>
                <View style={[styles.switchLeftCell, { borderRightColor: surface.border }]}>
                  <Text style={[styles.switchHint, { color: surface.inkMuted }]}>New to ChrolloMark?</Text>
                </View>
                <View style={[styles.switchRightCell, { backgroundColor: surface.blockElevated }]}>
                  <Text style={[styles.switchAction, { color: MatureTones.plum.highlight }]}>Create Account</Text>
                  <IconSymbol name="arrow.right" size={12} color={MatureTones.plum.highlight} />
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  innerColumn: {
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  brutalCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 42,
    borderBottomWidth: 1.5,
  },
  brandCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  brandDot: { width: 7, height: 7, borderRadius: 3.5 },
  brandLabel: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.7 },
  closeCell: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1.5,
  },
  heroCell: {
    padding: 22,
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: '#fff5ff',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginTop: 4,
  },
  subtitle: { fontSize: 13.5, fontWeight: '600', textAlign: 'center' },
  fieldCell: {
    padding: 16,
    borderBottomWidth: 1.5,
    gap: 8,
  },
  inputLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 10,
  },
  input: { flex: 1, fontSize: 14.5, fontWeight: '700' },
  submitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
  },
  buttonDisabled: { opacity: 0.65 },
  submitText: { color: '#fff5ff', fontSize: 14.5, fontWeight: '900', letterSpacing: 0.3 },
  switchRow: {
    flexDirection: 'row',
    height: 46,
  },
  switchLeftCell: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRightWidth: 1.5,
  },
  switchHint: { fontSize: 12.5, fontWeight: '700' },
  switchRightCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
  },
  switchAction: { fontSize: 12.5, fontWeight: '900' },
});
