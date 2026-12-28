# Degenerat na Androida

**Android 8.0+** · **Twitch i Kick** · **7TV i BetterTTV** · **Material You i AMOLED**

Nieoficjalna aplikacja widza dla [degenerat.pl](https://degenerat.pl/). Oglądaj wspólny seans z kamerką streamera oraz czatem. Źródła czatu i kamerki możesz wybrać niezależnie. Do działania potrzebne są Android 8.0 lub nowszy, aktualny Android System WebView lub Chrome oraz połączenie z internetem.

**[Pobierz APK 1.0](https://github.com/michalkichal2436/degenerat-android/releases/download/v1.0/Degenerat-v1.0.apk)** · [Informacje i suma kontrolna](docs/RELEASE-1.0.md) · [Budowanie i testy](CONTRIBUTING.md) · [Instrukcja obsługi](#instalacja-i-obsługa)

## Zrzuty ekranu

<table>
  <thead>
    <tr><th>Tryb jasny</th><th>Tryb ciemny</th></tr>
  </thead>
  <tbody>
    <tr>
      <td align="center"><img src="docs/screenshots/pion-jasny.png" width="234" alt="Pion, tryb jasny. Kamerka i statystyki między filmem a czatem."></td>
      <td align="center"><img src="docs/screenshots/pion-ciemny.png" width="234" alt="Pion, tryb ciemny. Kamerka i statystyki między filmem a czatem."></td>
    </tr>
    <tr>
      <td align="center"><img src="docs/screenshots/poziom-jasny.png" width="440" alt="Poziom, tryb jasny. Kamerka i czat po prawej stronie filmu."></td>
      <td align="center"><img src="docs/screenshots/poziom-ciemny.png" width="440" alt="Poziom, tryb ciemny. Kamerka i czat po prawej stronie filmu."></td>
    </tr>
  </tbody>
</table>

Widok przed seansem z przykładowym czatem, statystykami i planszą w oknie kamerki.

## Instalacja i obsługa

Pobierz `Degenerat-v1.0.apk` z sekcji **Releases**. Jeśli masz wcześniejszą wersję testową z tego projektu, wybierz **Aktualizuj**. Możesz również [zbudować aplikację ze źródeł](CONTRIBUTING.md).

1. Przenieś `Degenerat-v1.0.apk` na telefon i otwórz plik. Jeśli Android poprosi o zgodę na instalowanie z tego źródła, zezwól tylko wybranej aplikacji na czas instalacji.
2. Przy pierwszym uruchomieniu serwis wyświetla własny formularz weryfikacji wieku. Jest przeznaczony dla osób pełnoletnich.
3. Przy starcie pojawia się [instrukcja](docs/guide-1.0.png). Zaznacz **Nie wyświetlaj ponownie** i stuknij **Rozumiem**, aby pominąć ją przy kolejnych uruchomieniach. Instrukcję możesz otworzyć ponownie w sekcji **Wygląd**.
4. **Stuknij dwukrotnie w film**, również podczas oczekiwania na seans. Sterowanie zniknie po 3,5 sekundy lub po kolejnym podwójnym stuknięciu. Koło zębate otwiera ustawienia. Wybierz **Gotowe**, żeby zapisać zmiany, lub zamknij okno krzyżykiem, żeby je anulować.
5. Aplikacja działa od krawędzi do krawędzi. W poziomie kamerka i czat są po prawej. Przycisk **Sam film** ukrywa panel i wyłącza dźwięk kamerki. **Z panelem** przywraca poprzedni układ. Paski systemowe można przywołać gestem od krawędzi.

## Ustawienia

- **Film** pozwala zmieniać jakość udostępnioną dla materiału, głośność i kadrowanie. Opcja **Wypełnij ekran** domyślnie powiększa wideo HTML5 bez rozciągania, co może przyciąć krawędzie obrazu. Jeżeli w samym nagraniu są czarne pasy, użyj powiększenia od 100 do 175%. Aby zobaczyć cały kadr, wyłącz wypełnienie i ustaw 100%. Odtwarzacze w ramkach mogą stosować własne proporcje obrazu.
- **Kamerka** pozwala włączyć albo wyłączyć transmisję, wybrać kanał, zmienić głośność niezależnie od filmu i ukryć statystyki. Przełącznik **Kamerka po lewej** zamienia ją miejscami ze statystykami.
- **Czat** pozwala wybrać kanał, wyłączyć czat i dostosować tekst, odstępy oraz emotki. Domyślnie ukrywane są wiadomości od demonzzbot i StreamElements na Twitchu. Oba filtry można wyłączyć osobno. Własne loginy oddziel spacjami, przecinkami lub nowymi liniami. Wielkość liter i początkowy znak @ nie mają znaczenia. Filtr działa wyłącznie w aplikacji.
- **Wygląd** umożliwia włączenie czarnego tła AMOLED, zmianę szerokości panelu czatu z kamerką w poziomie od 15 do 45% oraz otwarcie instrukcji. Bez trybu AMOLED aplikacja używa motywu telefonu i kolorów Material You od Androida 12.

Wybór źródła kamerki i czatu działa niezależnie. Opcja **Ze strony** podąża za ustawieniami sali, a **Twitch** i **Kick** pozwalają wpisać nazwę lub wkleić adres kanału. Puste pole przywraca kanał danej platformy wskazany przez serwis.

## Statystyki i kamerka

W pionie statystyki pojawiają się po lewej, a kamerka po prawej. Obie części mają równą szerokość. Wyłączenie kamerki ukrywa również jej statystyki. Pełny ekran w poziomie pozostawia miejsce na kamerkę i czat.

- Zegar pokazuje czas od rozpoczęcia transmisji na Twitchu. Jeśli dostępny jest tylko czas rozpoczęcia na Kicku, aplikacja korzysta z niego. Obok ikon Twitcha i Kicka widać liczbę widzów. Zero oznacza brak widzów lub kanał offline, a kreska oznacza brak danych.
- Przy ustawieniu **Ze strony** aplikacja używa kanału kamerki oraz nazwy kanału drugiej platformy podanej przez serwis. Przy ręcznym wyborze kamerki wyszukuje tę samą nazwę na obu platformach. Konta o takiej samej nazwie mogą należeć do różnych osób. Dane oglądalności pochodzą z publicznych usług [IVR](https://api.ivr.fi/) dla Twitcha i Kicka dla jego kanałów. Dostawcy mogą zwracać wyniki z opóźnieniem.
- Liczniki 7TV i BTTV dotyczą wybranego czatu. Stuknięcie statystyk odświeża widownię, czas i zestawy emotek, zachowując połączenie z czatem i odtwarzanie filmu. Automatyczne odświeżanie widowni odbywa się co minutę, a zestawów emotek co 15 minut.
- Kamerki Twitcha i Kicka startują z dźwiękiem, domyślnie na 60%. Głośność filmu jest niezależna. Aby wyciszyć transmisję lub ją zatrzymać, użyj przycisków odtwarzacza kamerki. Jeśli platforma wymaga działania użytkownika, stuknij przycisk odtwarzania w kamerce.

## Czat i emotki

Czat działa w trybie do odczytu. W ustawieniach czatu widać stan połączenia i odnośnik **Otwórz kanał**. Ustawienia są przechowywane lokalnie. Aplikacja nie wymaga dostępu do aparatu, mikrofonu ani plików telefonu. Jedynym uprawnieniem w APK jest `INTERNET`.

- Twitch korzysta z publicznego IRC przez WebSocket. Aplikacja odczytuje identyfikator kanału z komunikatu serwera.
- Kick korzysta z osadzonego czatu KickCX. Do momentu potwierdzenia połączenia i po rozłączeniu aplikacja pobiera ostatnie wiadomości z Kicka co 6 sekund. Przy bardzo szybkim czacie w tym trybie może brakować wpisów.
- Aplikacja pobiera globalne i kanałowe zestawy 7TV, globalne emotki BetterTTV, emotki kanału Twitch oraz emotki współdzielone BetterTTV. Dla kanału Kick zestaw BetterTTV pochodzi z konta Twitch powiązanego przez 7TV, jeśli takie powiązanie istnieje. Przy błędzie odświeżania aplikacja zachowuje ostatni pobrany zestaw z danego źródła. Awaria dostawcy może spowodować wyświetlenie kodu emotki zamiast obrazka.
- Odtwarzanie i synchronizację prowadzi strona. Zmiany w strukturze jej kontrolek, połączeniu Socket.IO lub API dostawców mogą wymagać aktualizacji aplikacji.

Aplikacja otwiera stronę i odtwarzacze w Android WebView z obsługą JavaScript, pamięci witryn i ciasteczek. Korzysta z usług degenerat.pl, Twitch, IVR, Kick, KickCX, 7TV, BetterTTV i źródeł mediów wybranych przez serwis. Nie zawiera kopii filmów z serwisu.

## Kod i zasoby

Identyfikator pakietu to `pl.degenerat.viewer`. Projekt jest niezależny od operatorów wykorzystywanych usług. Nie przypisano mu licencji open source. Gradle Wrapper zawiera własne informacje licencyjne.
