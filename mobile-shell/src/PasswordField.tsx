import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type TextStyle } from "react-native";

/** Visibility is local UI state; never copy the password into another store. */
export function PasswordField({ label, placeholder, value, onChangeText, inputStyle, placeholderColor, editable = true, newPassword = false }: {
  label: string; placeholder: string; value: string; onChangeText(value: string): void;
  inputStyle: StyleProp<TextStyle>; placeholderColor: string; editable?: boolean; newPassword?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => { if (!value) setVisible(false); }, [value]);
  return <View style={styles.row}>
    <TextInput accessibilityLabel={label} style={[inputStyle, styles.input]} autoCapitalize="none" autoCorrect={false} autoComplete={newPassword ? "new-password" : "current-password"} secureTextEntry={!visible} value={value} onChangeText={onChangeText} editable={editable} placeholderTextColor={placeholderColor} placeholder={placeholder} />
    <Pressable accessibilityRole="button" accessibilityLabel={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} accessibilityState={{ disabled: !editable }} disabled={!editable} onPress={() => setVisible(current => !current)} hitSlop={4} style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.eye, { borderColor: placeholderColor }]} />
        <View style={[styles.pupil, { backgroundColor: placeholderColor }]} />
        {visible ? <View style={[styles.slash, { backgroundColor: placeholderColor }]} /> : null}
      </View>
    </Pressable>
  </View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { flex: 1, minWidth: 0 },
  toggle: { minWidth: 52, minHeight: 48, paddingHorizontal: 8, justifyContent: "center", alignItems: "center" },
  icon: { width: 24, height: 24 },
  eye: { position: "absolute", left: 1, top: 5, width: 22, height: 14, borderWidth: 1.8, borderRadius: 12 },
  pupil: { position: "absolute", left: 9, top: 9, width: 6, height: 6, borderRadius: 3 },
  slash: { position: "absolute", left: -2, top: 11, width: 28, height: 2, borderRadius: 1, transform: [{ rotate: "45deg" }] },
  pressed: { opacity: 0.65 },
});
