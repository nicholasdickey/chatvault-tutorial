import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle } from "react-native";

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
      <Text style={[styles.toggleText, { color: placeholderColor }]}>{visible ? "Hide" : "Show"}</Text>
    </Pressable>
  </View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { flex: 1, minWidth: 0 },
  toggle: { minWidth: 52, minHeight: 48, paddingHorizontal: 8, justifyContent: "center", alignItems: "center" },
  toggleText: { color: "#60A5FA", fontSize: 15, fontWeight: "600" },
  pressed: { opacity: 0.65 },
});
