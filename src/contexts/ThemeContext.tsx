
"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import type { ThemeProviderProps } from "next-themes/dist/types"

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}

// Custom hook to use the theme context if needed elsewhere, though next-themes provides useTheme
export function useThemeContext() {
    const context = React.useContext(NextThemesProvider)
    if (context === undefined) {
        throw new Error("useThemeContext must be used within a ThemeProvider from next-themes")
    }
    // This is not the standard way to get theme state from next-themes.
    // Standard way is: import { useTheme } from "next-themes"
    // This hook is just an example if deeper context access were needed.
    // For actual theme usage, prefer useTheme from 'next-themes'.
    return {
        // theme: (context as any).theme, // Example, not directly available
        // setTheme: (context as any).setTheme // Assuming setTheme was intended
    };
}
