# Mobile App Design System

## Overview
This document outlines the design system used across The Pin Well mobile application. All screens and components should follow these guidelines for consistency.

## Color System

### Primary Colors
- **Primary**: `#2563EB` - Main action color, header background
- **Primary Light**: `#3B82F6` - Secondary buttons, lighter variant
- **Primary Dark**: `#1E40AF` - Hover/pressed states

### Status Colors
- **Success**: `#10B981` - Approvals, positive actions
- **Danger**: `#EF4444` - Destructive actions, errors
- **Warning**: `#F59E0B` - Attention needed, caution states
- **Info**: `#06B6D4` - Informational messages

### Neutral Colors
- **White**: `#FFFFFF` - Backgrounds, cards
- **Gray 50-900**: Grayscale for text, dividers, borders
- **Black**: `#000000` - Fallback text color

## Typography

### Font Sizes
- **H1**: 32px (bold) - Page titles
- **H2**: 28px (bold) - Section headers
- **H3**: 24px (bold) - Card titles
- **Body**: 14-16px - Main content
- **Caption**: 12px - Labels, hints
- **Label**: 12px (semibold) - Form labels

### Font Weights
- **Regular**: 400 - Body text
- **Medium**: 500 - Emphasis
- **Semibold**: 600 - Form labels, button text
- **Bold**: 700 - Headings, titles

## Spacing Scale
- **XS**: 4px
- **SM**: 8px
- **MD**: 12px
- **LG**: 16px
- **XL**: 20px
- **2XL**: 24px
- **3XL**: 32px

## Components

### CustomHeader
The main header component used across all screens.

**Features:**
- Government logos (Anuvadini, Ministry, MoHUA)
- Responsive design for all screen sizes
- Back button support for nested screens
- Logout button with confirmation dialog
- Optional subtitle for additional context

**Usage:**
```jsx
<CustomHeader 
  title="My Wells"
  showBack={true}
  showLogout={true}
  subtitle="View and manage your wells"
/>
```

### Card Component
Reusable card container with multiple variants.

**Variants:**
- `default` - Subtle shadow
- `elevated` - More prominent shadow
- `outlined` - Border only, no shadow

**Border Colors:**
- `blue` - Primary actions
- `green` - Completed/approved
- `red` - Pending/alert
- `amber` - In progress
- `purple` - Secondary

**Usage:**
```jsx
<Card variant="elevated" borderColor="blue" padding={16}>
  <Text>Card content</Text>
</Card>
```

### Button Component
Consistent button styling with multiple variants.

**Variants:**
- `primary` - Main action button
- `secondary` - Alternative action
- `danger` - Destructive actions
- `ghost` - Text-only button

**Sizes:**
- `small` - Compact buttons
- `medium` - Standard buttons
- `large` - Full-width or prominent

**Features:**
- Icon support (left/right placement)
- Loading state
- Disabled state
- Full width option

**Usage:**
```jsx
<Button 
  label="Submit"
  variant="primary"
  size="medium"
  icon="send"
  onPress={handleSubmit}
/>
```

### SectionHeader Component
For section dividers and headers within screens.

**Features:**
- Left-aligned title and optional subtitle
- Right action button with icon
- Optional divider line

**Usage:**
```jsx
<SectionHeader 
  title="Dashboard"
  subtitle="Your well statistics"
  rightAction="View All"
  onRightActionPress={handleViewAll}
/>
```

## Grid & Layout

### Padding
- Screens: 16px bottom, 16px horizontal
- Cards: 16px
- Lists: 12px between items

### Margins
- Section gap: 16px
- Card gap: 8px
- Line height: 1.5x font size

## Border Radius
- **XS**: 4px - Small badges
- **SM**: 6px - Minimal roundness
- **MD**: 8px - Buttons, cards
- **LG**: 12px - Large cards, modals
- **Full**: 999px - Circles

## Shadows

### iOS/Android Elevation
- **xs** (elevation: 1) - Subtle depth
- **sm** (elevation: 2) - Light lift
- **md** (elevation: 3) - Standard
- **lg** (elevation: 6) - Prominent
- **xl** (elevation: 8) - Modal/overlay

## Responsive Design

### Breakpoints
- **Small screens** (<370px): Compact spacing, smaller text
- **Medium screens** (370-410px): Standard layout
- **Large screens** (>410px): Spacious layout

### Touch Targets
- Minimum touch area: 44x44px
- Padding around buttons: 8px (hitSlop)

## Screen Structure

All screens should follow this structure:

```
+─────────────────────────────+
│      CustomHeader           │  Height: auto (logos + nav)
+─────────────────────────────+
│                             │
│    ScrollView / Content     │  Padding: 16px
│                             │  Space between sections: 16px
│                             │
+─────────────────────────────+
│    BottomTabNavigator       │  Fixed height
+─────────────────────────────+
```

## Best Practices

1. **Always import from theme**: Use `colors`, `spacing`, `borderRadius`, `shadows` from `src/theme`
2. **Use components**: Prefer `<Card>`, `<Button>`, `<SectionHeader>` over plain views
3. **Consistent spacing**: Use the spacing scale, don't hardcode pixels
4. **Responsive design**: Test on various screen sizes
5. **Accessibility**: Ensure all buttons have sufficient size and contrast
6. **Icons**: Use `@expo/vector-icons` Ionicons consistently
7. **Loading states**: Show spinners during async operations
8. **Error states**: Use danger color for errors, display helpful messages

## Import Guidelines

### For New Components/Screens:
```javascript
import { colors, spacing, borderRadius, shadows } from '../theme'
import { CustomHeader, Card, Button, SectionHeader } from '../components'
```

### For Cleaner Code:
```javascript
// Instead of:
import CustomHeader from '../../components/CustomHeader'
import Card from '../../components/Card'

// Use:
import { CustomHeader, Card } from '../../components'
```

## File Structure
```
mobile-app/src/
├── components/
│   ├── index.js           (exports all components)
│   ├── CustomHeader.js
│   ├── Card.js
│   ├── Button.js
│   └── SectionHeader.js
├── theme/
│   └── index.js          (all design tokens)
├── screens/
│   ├── auth/
│   ├── dashboard/
│   ├── wells/
│   └── ...
└── contexts/
```

## Future Improvements

1. Dark mode support (toggle in Settings)
2. Additional button states (loading, success, error)
3. Form components (TextInput, Select, Checkbox)
4. Modal overlay system
5. Toast notifications system
6. Animation library integration

---

For questions or changes to this design system, please refer to the component implementations in `src/components/`.
