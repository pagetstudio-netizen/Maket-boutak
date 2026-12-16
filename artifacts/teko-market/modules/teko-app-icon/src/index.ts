import { requireOptionalNativeModule } from 'expo-modules-core';

type TekoAppIconNativeModule = {
  getSupportedIconIds(): string[];
  getCurrentIconId(): string;
  setIcon(iconId: string): Promise<string>;
};

export default requireOptionalNativeModule<TekoAppIconNativeModule>('TekoAppIcon');
