// even-toolkit/web — Shared web UI components for Even Realities apps

// Utils
export { cn } from './utils/cn.js';

// Icons
export { Icon, registerIcon, registerIcons, getIconNames } from './icons/index.js';
export type { IconProps, IconComponent } from './icons/index.js';
export { allIcons } from './icons/svg-icons.js';
export { svgCatalog, svgIconNames, svgIconCount } from './icons/svg-catalog.js';

// Primitives
export { Button, buttonVariants } from './components/button.js';
export type { ButtonProps } from './components/button.js';

export { Card, cardVariants } from './components/card.js';
export type { CardProps } from './components/card.js';

export { Badge, badgeVariants } from './components/badge.js';
export type { BadgeProps } from './components/badge.js';

export { Input } from './components/input.js';
export type { InputProps } from './components/input.js';

export { Textarea } from './components/textarea.js';
export type { TextareaProps } from './components/textarea.js';

export { Select } from './components/select.js';
export type { SelectProps, SelectOption } from './components/select.js';

export { Progress } from './components/progress.js';
export type { ProgressProps } from './components/progress.js';

export { StatusDot } from './components/status-dot.js';
export type { StatusDotProps } from './components/status-dot.js';

export { Pill } from './components/pill.js';
export type { PillProps } from './components/pill.js';

export { Toggle } from './components/toggle.js';
export type { ToggleProps } from './components/toggle.js';

export { MultiSelect } from './components/multi-select.js';
export type { MultiSelectProps, MultiSelectOption } from './components/multi-select.js';

export { SegmentedControl } from './components/segmented-control.js';
export type { SegmentedControlProps, SegmentedControlOption } from './components/segmented-control.js';

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './components/table.js';

export { Kbd } from './components/kbd.js';
export type { KbdProps } from './components/kbd.js';

export { Divider, dividerVariants } from './components/divider.js';
export type { DividerProps } from './components/divider.js';

// Layout & Navigation
export { NavBar } from './components/nav-bar.js';
export type { NavBarProps, NavItem } from './components/nav-bar.js';

export { Page } from './components/page.js';
export type { PageProps } from './components/page.js';

export { ScreenHeader } from './components/screen-header.js';
export type { ScreenHeaderProps } from './components/screen-header.js';

export { SectionHeader } from './components/section-header.js';
export type { SectionHeaderProps } from './components/section-header.js';

export { SettingsGroup } from './components/settings-group.js';
export type { SettingsGroupProps } from './components/settings-group.js';

export { CategoryFilter } from './components/category-filter.js';
export type { CategoryFilterProps } from './components/category-filter.js';

export { ListItem } from './components/list-item.js';
export type { ListItemProps } from './components/list-item.js';

export { SwipeToDelete } from './components/swipe-to-delete.js';
export type { SwipeToDeleteProps } from './components/swipe-to-delete.js';

export { SearchBar } from './components/search-bar.js';
export type { SearchBarProps } from './components/search-bar.js';

// Feedback & Overlay
export { TimerRing } from './components/timer-ring.js';
export type { TimerRingProps } from './components/timer-ring.js';

export { Dialog } from './components/dialog.js';
export type { DialogProps, DialogAction } from './components/dialog.js';

export { Toast, toastVariants } from './components/toast.js';
export type { ToastProps } from './components/toast.js';

export { EmptyState } from './components/empty-state.js';
export type { EmptyStateProps } from './components/empty-state.js';

export { Loading } from './components/loading.js';
export type { LoadingProps } from './components/loading.js';

// New components from Figma Design Guidelines
export { NavHeader } from './components/nav-header.js';
export type { NavHeaderProps } from './components/nav-header.js';

export { BottomActionBar } from './components/bottom-action-bar.js';
export type { BottomActionBarProps } from './components/bottom-action-bar.js';

export { BottomSheet } from './components/bottom-sheet.js';
export type { BottomSheetProps } from './components/bottom-sheet.js';

export { CTAGroup } from './components/cta-group.js';
export type { CTAGroupProps, CTAAction } from './components/cta-group.js';

export { Tag, TagCarousel, TagCard } from './components/tag.js';
export type { TagProps, TagCarouselProps, TagCardProps } from './components/tag.js';

export { SliderIndicator, PageIndicator } from './components/indicator.js';
export type { SliderIndicatorProps, PageIndicatorProps } from './components/indicator.js';

// Phase 1A: Foundational components
export { Checkbox } from './components/checkbox.js';
export type { CheckboxProps } from './components/checkbox.js';

export { RadioGroup } from './components/radio-group.js';
export type { RadioGroupProps, RadioOption } from './components/radio-group.js';

export { Slider } from './components/slider.js';
export type { SliderProps } from './components/slider.js';

export { PagedCarousel, CardCarousel } from './components/paged-carousel.js';
export type { PagedCarouselProps, CardCarouselProps } from './components/paged-carousel.js';

export { Skeleton, skeletonVariants } from './components/skeleton.js';
export type { SkeletonProps } from './components/skeleton.js';

export { InputGroup } from './components/input-group.js';
export type { InputGroupProps } from './components/input-group.js';

export { StepIndicator } from './components/step-indicator.js';
export type { StepIndicatorProps } from './components/step-indicator.js';

export { ConfirmDialog } from './components/confirm-dialog.js';
export type { ConfirmDialogProps } from './components/confirm-dialog.js';

// Phase 1B: Premium components
export { ChatContainer, ChatBubble, ChatInput, ChatThinking, ChatCodeBlock, ChatDiff, ChatToolCall, ChatCommand, ChatError } from './components/chat.js';
export type { ChatMessage, ChatContainerProps, ChatBubbleProps, ChatInputProps, ToolCall, CodeBlock } from './components/chat.js';

export { Calendar } from './components/calendar.js';
export type { CalendarProps, CalendarEvent, CalendarEventMove, CalendarView } from './components/calendar.js';

export { Sparkline, LineChart, BarChart, PieChart, StatCard } from './components/chart.js';
export type { SparklineProps, LineChartProps, LineChartPoint, BarChartProps, BarChartItem, PieChartProps, PieChartItem, StatCardProps } from './components/chart.js';

// Phase 1C: Data visualization
export { Timeline } from './components/timeline.js';
export type { TimelineProps, TimelineEvent } from './components/timeline.js';

export { StatGrid } from './components/stat-grid.js';
export type { StatGridProps, StatItem } from './components/stat-grid.js';

export { StatusProgress } from './components/status-progress.js';
export type { StatusProgressProps, StatusProgressStep } from './components/status-progress.js';

// Phase 1D: Input & Media
export { FileUpload } from './components/file-upload.js';
export type { FileUploadProps } from './components/file-upload.js';

export { VoiceInput, WaveformVisualizer } from './components/voice-input.js';
export type { VoiceInputProps, WaveformVisualizerProps } from './components/voice-input.js';

export { ImageGrid, ImageViewer } from './components/image-viewer.js';
export type { ImageGridProps, ImageViewerProps, ImageItem } from './components/image-viewer.js';

export { AudioPlayer } from './components/audio-player.js';
export type { AudioPlayerProps } from './components/audio-player.js';

// App Shell
export { AppShell } from './components/app-shell.js';
export type { AppShellProps } from './components/app-shell.js';

export { SideDrawer, DrawerTrigger, DrawerHeaderContext, useDrawerHeader } from './components/side-drawer.js';
export type { SideDrawerProps, SideDrawerItem, DrawerHeaderConfig, DrawerHeaderContextValue } from './components/side-drawer.js';

export { DrawerShell } from './components/drawer-shell.js';
export type { DrawerShellProps } from './components/drawer-shell.js';

// Scroll Picker
export { ScrollPicker, DatePicker, TimePicker, SelectionPicker } from './components/scroll-picker.js';
export type { ScrollPickerProps, ScrollColumn, DatePickerProps, TimePickerProps, SelectionPickerProps } from './components/scroll-picker.js';
