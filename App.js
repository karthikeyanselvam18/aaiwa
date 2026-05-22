import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp } from '@react-native-firebase/app';
import {
  AuthorizationStatus,
  getMessaging,
  getToken,
  requestPermission,
} from '@react-native-firebase/messaging';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { LocaleConfig } from 'react-native-calendars';
import DeviceInfo from 'react-native-device-info';
import 'react-native-gesture-handler';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import SimpleToast from './aaiwa/components/CustomToast/SimpleToast';
import {
  getFromLocalStorage,
  getFromSecureStorage,
  removeFromLocalStorage,
  removeFromSecureStorage,
} from './aaiwa/helpers/localStorage';
import { loadLanguageFromStorage } from './aaiwa/locales/i18n';
import AppNavigator from './aaiwa/Navigation/AppNavigator';
import {
  getActiveRouteName,
  navigate,
  navigationRef,
  resetToHome,
  resetToLogin,
} from './aaiwa/Navigation/NavigationService';
import SplashScreen from './aaiwa/pages/splashScreen/SplashScreen';
import NetworkProvider from './aaiwa/services/NetworkProvider';
import {
  useDeviceStore,
  useLanguageStore,
  useUserInfoStore,
} from './aaiwa/stores';
import { AuthService } from './aaiwa/services';
import { hp, isNewVersionAvailable, wp } from './aaiwa/helpers/common';
import dynamicLinks from '@react-native-firebase/dynamic-links';
import { OneSignal, LogLevel } from 'react-native-onesignal';
import { check, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { ServerCrashScreen } from './aaiwa/components/Utility';
import useUtilityStore from './aaiwa/stores/UtilityStore';
import Config from 'react-native-config';
import { LogBox } from 'react-native';

LogBox.ignoreAllLogs(true); // 🚫 hides all warnings
const ONE_SIGNAL_APP_ID = Config.ONE_SIGNAL_APP_ID;

const Stack = createNativeStackNavigator();
const MIN_SPLASH_TIME = 500;

// Locale Config
LocaleConfig.locales['ar'] = {
  monthNames: [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
  ],
  monthNamesShort: [
    'ينا',
    'فبر',
    'مار',
    'أبر',
    'ماي',
    'يون',
    'يول',
    'أغس',
    'سبت',
    'أكت',
    'نوف',
    'ديس',
  ],
  dayNames: [
    'الأحد',
    'الإثنين',
    'الثلاثاء',
    'الأربعاء',
    'الخميس',
    'الجمعة',
    'السبت',
  ],
  dayNamesShort: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'],
  today: 'اليوم',
};

LocaleConfig.locales['en'] = {
  monthNames: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  monthNamesShort: [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ],
  dayNames: [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ],
  dayNamesShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  today: 'Today',
};


export default function App() {
  const { setDeviceId, setDeviceType, setDeviceToken } = useDeviceStore();
  const { token, setToken, setCountryCodeNumber, setPhoneNumber, phone_number, full_name } =
    useUserInfoStore();
  const { language, setLanguage } = useLanguageStore();
  const { isServerDown } = useUtilityStore()
  const [loading, setLoading] = useState(true);
  const [navigatTo, setNavigatTo] = useState('LanguageSetup');
  const [bootstrapped, setBootstrapped] = useState(false);

  const shouldHandleDeepLinks = typeof token === 'string' && token.trim().length > 0;
  const linking = useMemo(() => {
    if (!bootstrapped) return undefined;
    return {
      prefixes: ["aaiwaapp://", "https://aaiwa-load.pcstaging.in/"],
      // override URL handling
      getInitialURL: async () => {
        console.log({ token, shouldHandleDeepLinks });

        if (!shouldHandleDeepLinks) {
          // 🚫 Skip deep link, always go Login
          console.log("Deep linking disabled → redirecting to Login");
          return "aaiwaapp://LanguageSetup";
        }
        const url = await Linking.getInitialURL();
        console.log("Opening deep link:", url);

        return url;
      },

      subscribe(listener) {
        const onReceiveURL = async ({ url }) => {
          if (!shouldHandleDeepLinks) {
            console.log("Deep linking disabled → redirecting to Login");
            resetToLogin()
            return; // 🚫 Don't forward to the listener
          }

          // Allow navigation
          listener(url);
        };

        // Listen to incoming URLs
        const subscription = Linking.addEventListener("url", onReceiveURL);

        return () => {
          subscription.remove();
        };
      },

      config: {
        screens: {
          // LanguageSetup: "languageSetup",
          LanguageSetup: {
            path: 'languageSetup',
            parse: {
              referralCode: (code) => `${code}`, // automatically parses query param
            },
          },
          Login: "login",
          TabNavigator: {
            screens: {
              Home: "home",
              Bookings: "bookings",
              SpinWheel: "spinwheel",
              MyPoints: {
                path: 'mypoints',
                parse: {
                  pageType: (val) => `${val}`,
                },
              },
            }
          },
          // service_id: 95, sub_service_id: null, : ''}
          MainCategory: {
            path: 'service',
            parse: {
              service_id: (service_id) => `${service_id}`, // automatically parses query param
              sub_service_id: (sub_service_id) => `${sub_service_id}`, // automatically parses query param
              opt_service_id: (opt_service_id) => `${opt_service_id}`, // automatically parses query param
            },
          },
        }
      }
    }
  }, [bootstrapped, shouldHandleDeepLinks]);

  const Onesingalinit = async () => {
    console.log(ONE_SIGNAL_APP_ID, 'onesignal app id');
    if (!ONE_SIGNAL_APP_ID) return;

    // Set verbose logging for debug (optional)
    OneSignal.Debug.setLogLevel(LogLevel.Verbose);

    // Initialize OneSignal with your app ID
    await OneSignal.initialize(ONE_SIGNAL_APP_ID);
    // await OneSignal.login("+916380893904");

    // Request notification permission (especially needed for Android 13+)
    OneSignal.Notifications.requestPermission(false);
  };
  useEffect(() => {
    const initializeApp = async () => {
      const startTime = Date.now();
      try {
        await requestUserPermission();
        await Onesingalinit();
        await checkFreshInstall();
        await loadLanguage();
        await getDeviceId();
        await loadStoredToken();
        setBootstrapped(true);
        await loadUserInfo();
        const isLanChanged = await getFromLocalStorage('IS_LANGUAGE_CHANGED');
        const isVisitedBefore = await getFromLocalStorage('isVisitedBefore');
        if (isLanChanged) {
          if (phone_number && full_name) {
            setNavigatTo('WelcomeBackBioAuth');
          } else {
            setNavigatTo('Login');
          }
          await removeFromLocalStorage('IS_LANGUAGE_CHANGED');
        }
      } catch (error) {
        console.error('Initialization error:', error);
      } finally {
        const endTime = Date.now();
        const timeElapsed = endTime - startTime;
        if (timeElapsed < MIN_SPLASH_TIME) {
          setTimeout(() => setLoading(false), MIN_SPLASH_TIME - timeElapsed);
        } else {
          setLoading(false);
        }
      }
    };
    initializeApp();
  }, []);

  // Set locale based on RTL
  useEffect(() => {
    LocaleConfig.defaultLocale = language == 'ar' ? 'ar' : 'en';
  }, [language]);

  const getDeviceId = async () => {
    const uniqueId = await DeviceInfo.getUniqueId();
    setDeviceId(uniqueId);
    const dType = Platform.OS;
    setDeviceType(dType);
  };
  const checkFreshInstall = async () => {
    try {
      const isFreshInstall = await AsyncStorage.getItem('install_flag');

      if (!isFreshInstall) {
        // 🔐 Fresh install: clear any leftover Keychain tokens (iOS only concern)
        await removeFromSecureStorage();
        await AsyncStorage.setItem('install_flag', 'true');
      }
    } catch (error) {
      console.warn('Error checking install flag:', error);
    }
  };

  const requestUserPermission = async () => {
    try {
      const app = getApp();
      const messaging = getMessaging(app);
      const authStatus = await requestPermission(messaging);
      const enabled =
        authStatus === AuthorizationStatus.AUTHORIZED ||
        authStatus === AuthorizationStatus.PROVISIONAL;
      if (enabled) {
        await getFcmToken(messaging);
      }
    } catch (error) {
      console.error('Permission request error:', error);
    }
  };

  const getFcmToken = async (messaging) => {
    try {
      const fcmToken = await getToken(messaging);
      if (fcmToken) {
        setDeviceToken(fcmToken);
      }
    } catch (error) {
      console.error('Error retrieving FCM token:', error);
    }
  };

  const loadLanguage = async () => {
    const storedLanguage = await loadLanguageFromStorage();
    if (storedLanguage) {
      setLanguage(storedLanguage);
    }
  };

  const loadUserInfo = async () => {
    const storedNumber = await getFromLocalStorage('PHONE_NUMBER');

    if (storedNumber) {
      // setPhoneNumber(storedNumber.number);
      // setCountryCodeNumber(storedNumber.countryCodeNumber);
    }
  };

  const loadStoredToken = async () => {
    const storedToken = await getFromSecureStorage();
    // console.log({ storedToken });

    if (storedToken) {
      setToken(storedToken.value);
      // console.log(storedToken.value);
    } else {
      setToken("")
    }
  };

  const toastConfig = {
    simple: (props) => <SimpleToast {...props} />,
  };

  return (
    <SafeAreaProvider >
      <NetworkProvider loading={loading} >
        <GestureHandlerRootView style={{ flex: 1 }}>
          <NavigationContainer ref={navigationRef} linking={linking}>
            {loading ? (
              <SplashScreen />
            ) : (
              <AppNavigator
                initialRouteName={token ? 'TabNavigator' : navigatTo}
              //  initialRouteName={token ? 'Login' : 'WelcomeBackBioAuth'}
              // initialRouteName={token ? 'OnBoardForm' : 'WelcomeBackBioAuth'}
              // initialRouteName={token ? 'PackageCheckout' : 'PackageCheckout'}
              // initialRouteName={token ? 'PromotionalPackageViewDetailsBottomSheet' : 'PromotionalPackageViewDetailsBottomSheet'}
              />
            )}
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                zIndex: 999999,
                elevation: 999999,
                pointerEvents: 'box-none',
                width: wp(100),
                height: hp(100)
              }}
            >
              <Toast config={toastConfig} />
            </View>
            {isServerDown && <ServerCrashScreen />}
          </NavigationContainer>
        </GestureHandlerRootView>
      </NetworkProvider>
    </SafeAreaProvider>
  );
}
