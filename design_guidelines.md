# Design Guidelines: World Cup AI Photo Transformation App

## Design Approach

**Reference-Based Approach** drawing inspiration from:
- **Instagram/Snapcart** for camera interface patterns
- **Nike/Adidas** for sports energy and bold typography
- **Canva/Adobe Express** for transformation tool aesthetics
- **Linear** for clean, progressive workflow visualization

**Core Principles:**
- Energetic sports aesthetic with professional polish
- Clear step-by-step progression that builds excitement
- Immediate visual feedback at every stage
- Mobile-friendly but optimized for desktop webcam experience

## Typography

**Font Families:**
- Primary: **Inter** (Google Fonts) - Clean, modern, excellent at all sizes
- Accent: **Bebas Neue** (Google Fonts) - Bold, sporty headlines for impact

**Hierarchy:**
- Hero/Headings: Bebas Neue, 48-72px desktop / 36-48px mobile, uppercase for energy
- Primary Actions: Inter Bold, 18-20px, semibold
- Body Text: Inter Regular, 16px, line-height 1.6
- Task List Items: Inter Medium, 14-16px
- Labels/Captions: Inter Regular, 14px, subtle

## Layout System

**Spacing Units:** Tailwind units of **2, 4, 6, 8, 12, 16, 24**

**Container Strategy:**
- Main container: max-w-4xl centered for desktop
- Camera viewport: Maintain 16:9 or 4:3 aspect ratio
- Single-column flow for clarity
- Generous padding: p-6 mobile, p-8 desktop

**Vertical Rhythm:**
- Section spacing: space-y-8 for related elements
- Component spacing: space-y-12 between major sections
- Tight grouping: space-y-2 for labels and inputs

## Component Library

### Camera Interface
- **Live Preview:** Full-width card with rounded corners (rounded-lg), subtle shadow, aspect ratio locked
- **Permission State:** Center-aligned icon (camera with slash), clear headline, friendly explanation text
- **Capture Button:** Large, prominent, full-width on mobile, auto-width desktop (min-w-64), vibrant sports-themed treatment

### Input Field
- **Country/Team Input:** Single text input, medium height (h-12), rounded border, placeholder: "e.g., Brazil, Argentina, Spain..."
- Position: Directly below camera preview, above capture button
- Icon: Small soccer ball or flag icon prefix

### Progress Indicator
- **Task List Display:** Vertical list with checkmark animations
- Each task: Icon (circle outline → checkmark), task description, loading spinner when active
- Completed tasks: Green checkmark, fade transition
- Active task: Pulsing indicator, slightly larger
- Pending tasks: Gray, lower opacity

### Result Display
- **Generated Image:** Large hero display, same aspect ratio as camera preview, rounded corners
- **Download Button:** Prominent below image, icon + "Download Your World Cup Photo" text
- **Retry Option:** Secondary button, "Try Again" with camera icon

### Status Feedback
- **Loading States:** Smooth skeleton screens, shimmer effects
- **Error States:** Friendly error messages in card format, retry options
- **Success States:** Celebratory micro-animation on completion

## Imagery Strategy

### Hero Section
**Large Hero Image:** Yes - Sports stadium background
- **Description:** Dramatic wide-angle shot of a packed World Cup stadium at golden hour, crowd celebrating, slightly blurred/atmospheric
- **Placement:** Top of page, full-width, height 40-50vh
- **Overlay:** Dark gradient overlay (bottom to top) for text legibility
- **Content over image:** 
  - Hero headline: "Transform Into a World Cup Legend" (Bebas Neue, white)
  - Subheadline: "AI-powered photo magic in seconds" (Inter, white/80% opacity)
  - Buttons with backdrop-blur background for clarity

### Supporting Imagery
- **Soccer Icons:** Use Font Awesome for soccer ball, camera, checkmark, download icons
- **Decorative Elements:** Subtle abstract soccer field line patterns as background textures
- **Flag Icons:** Small country flag emojis or SVG icons next to team input

## Workflow-Specific Design

### Stage 1: Camera Setup (Initial)
- Full-width hero with stadium background
- Centered camera permission card
- Clear visual hierarchy: Icon → Headline → Description → Permission Button

### Stage 2: Ready to Capture
- Hero image fades or reduces in height
- Camera preview becomes focal point
- Input field and capture button in card below preview
- Background: Subtle field pattern texture

### Stage 3: Processing
- Camera preview frozen with subtle overlay
- Task list appears in animated sequence
- Progress bar or percentage indicator
- Maintain context with small preview thumbnail

### Stage 4: Result Reveal
- Dramatic reveal animation (scale-up, fade-in)
- Generated image takes hero position
- Download button prominent
- Option to retry small and secondary
- Social sharing hints optional

## Animation Guidelines

**Use sparingly, purposefully:**
- Camera capture: Quick camera shutter flash effect
- Task completion: Smooth checkmark draw animation
- Result reveal: Confident scale and fade entrance
- Button hovers: Subtle lift (translate-y-1) and shadow increase
- Loading: Smooth spinner or progress indication
- **No** excessive parallax, scroll triggers, or decorative animations

## Accessibility

- High contrast ratios for all text on backgrounds
- Focus states clearly visible on all interactive elements
- Camera permission messaging clear and reassuring
- Keyboard navigation for all actions
- Screen reader announcements for progress updates
- Clear error messages with recovery paths

## Responsive Behavior

**Desktop (1024px+):** 
- Two-column option for camera + instructions side-by-side
- Larger preview and result images
- More generous spacing (p-8, space-y-12)

**Tablet (768-1023px):**
- Single column maintained
- Slightly reduced preview size
- Medium spacing (p-6, space-y-8)

**Mobile (<768px):**
- Stack all elements vertically
- Full-width buttons
- Compact spacing (p-4, space-y-6)
- Ensure camera preview doesn't overwhelm viewport