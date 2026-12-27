# Praca nad aplikacją

Kod Androida znajduje się w `app/src/main/java`. Interfejs odtwarzacza i czat są w `app/src/main/assets`. Katalog `app/src/debug` zawiera stronę kontrolną i testowe materiały wideo. Dołączenie ich do wydania produkcyjnego jest zbędne.

## Budowanie

Projekt Gradle można otworzyć w Android Studio. Do testów użyto JDK 24, Gradle 9.6.0 z dołączonego wrappera, Android SDK Platform 35 i Build Tools 35.0.0. Ustaw `JAVA_HOME` i `ANDROID_HOME` lub wskaż SDK w Android Studio.

W systemach Linux i macOS uruchom w katalogu głównym projektu

```sh
bash ./gradlew assembleDebug assembleRelease lintRelease
```

W systemie Windows użyj PowerShell

```powershell
.\gradlew.bat assembleDebug
.\gradlew.bat assembleRelease lintRelease
```

Pakiet debug znajdziesz w `app/build/outputs/apk/debug/app-debug.apk`. Plik `app/build/outputs/apk/release/app-release-unsigned.apk` wymaga podpisania.

## Podpisywanie wydania

```powershell
.\sign-apk.ps1
```

Skrypt podpisujący jest przeznaczony dla Windows PowerShell. Przy pierwszym użyciu tworzy prywatny klucz w `.signing/release.p12` i hasło zabezpieczone przez Windows DPAPI w `.signing/password.dpapi`. Zachowaj klucz i możliwość odszyfrowania hasła w pierwotnym profilu Windows, aby móc wydawać aktualizacje. Nie udostępniaj katalogu `.signing`. Skrypt uruchomiony w czystej kopii projektu utworzy inny klucz. Zmiana podpisu wymaga odinstalowania wcześniejszej wersji. Pakiet debug ma oddzielny identyfikator aplikacji.

## Testy

W wersji debug test z parametrem `--es provider streamable` lub `--es provider youtube` zamiast `--ez test true` odtwarza wskazany film w ReactPlayer 2.16.0 na stronie kontrolnej. Po około dwóch sekundach odtwarzania test wysyła polecenie pauzy, a po 4,5 sekundy polecenie wznowienia. W logach ViewerTest widać czas filmu, stan pauzy, wysokość obrazu, liczbę klatek, wyciszenie i poziom głośności. Test wymaga internetu. Nie sprawdza synchronizacji z innymi widzami w sali.

Testy logiki działają w Node.js bez dodatkowych pakietów.

```powershell
node --test tests/viewer.test.cjs
```

Poniższy test dotyczy wersji debug na wybranym urządzeniu testowym z dostępem do sieci.

```powershell
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -S -n pl.degenerat.viewer.debug/pl.degenerat.viewer.PreviewActivity --ez test true
adb logcat -s ViewerTest:I
```

Ekran testowy używa lokalnej strony kontrolnej, dwóch krótkich syntetycznych plansz wideo MP4 i rzeczywistych publicznych usług czatu. Test dodaje przykłady emotek wyłącznie do lokalnie wyświetlanego widoku. Żadne wiadomości nie są publikowane. Ten ekran i materiały wideo są wyłączone z wydania instalacyjnego.

Do testu równoczesnego odtwarzania planszy i transmisji Twitcha zastąp `--ez test true` przez `--ez movie true --es twitch bonkol`. Wybierz nadający kanał. W logach wersji debug widać aktualny czas odtwarzania, stan wyciszenia i liczbę zdekodowanych bajtów audio.

Wersję testową 1.4 poprzedzającą publiczne wydanie 1.0 sprawdzono na emulatorze Androida 16 o rozdzielczości 1080 × 2400. Testy obejmują ukrywanie użytkowników Twitcha, ustawienia wyglądu i układu, jakość i głośność wideo, uruchamianie obu kamerek oraz dekodowanie emotek. Weryfikacja audio dotyczy dekodowania i poziomu głośności odtwarzacza. Testy nie obejmowały fizycznego telefonu, odsłuchu głośników ani wspólnego seansu na żywo.

## Zmiany w projekcie

Przed wysłaniem zmian uruchom testy Node.js oraz kompilację i lint. Jeśli zmiana dotyczy interfejsu, sprawdź obie orientacje ekranu. Do opisu dołącz wyniki testów i zanonimizowane zrzuty.

Workflow Android uruchamia testy Node.js, kompilację obu wariantów i lint. Testy z urządzeniem oraz podpisywanie APK wykonuje się lokalnie. Podczas aktualizacji Gradle zmień też sumę dystrybucji w pliku wrappera i sumę JAR w workflow.
