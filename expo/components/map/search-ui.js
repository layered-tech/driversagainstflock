import { DuoText } from '../design-system/duo-typography';
import { Icon } from '../design-system/icon';
import { DafButton, DafChip, DafIconButton } from '../design-system/primitives';
import { colors } from '../design-system/ui-theme.cjs';
import { NativeNavigationAction } from '../root/native-navigation';
import {
    NativeWindBottomSheetFlatList,
    NativeWindBottomSheetModal,
    NativeWindBottomSheetScrollView,
} from './native-components';

export const searchUi = {
    Text: DuoText,
    Icon,
    Button: DafButton,
    Chip: DafChip,
    IconButton: DafIconButton,
    colors,
    NavigationAction: NativeNavigationAction,
    Sheet: NativeWindBottomSheetModal,
    SheetList: NativeWindBottomSheetFlatList,
    SheetScrollView: NativeWindBottomSheetScrollView,
};
