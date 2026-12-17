# Graph Report - requestrr  (2026-12-17)

## Corpus Check
- Large corpus: 1676 files · ~750,725 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 3042 nodes · 8625 edges · 137 communities (117 shown, 20 thin omitted)
- Extraction: 90% EXTRACTED · 10% INFERRED · 0% AMBIGUOUS · INFERRED: 876 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99
- Community 100
- Community 101
- Community 102
- Community 104
- Community 105
- Community 106
- Community 107
- Community 108
- Community 109
- Community 110
- Community 111
- Community 112
- Community 113
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 119
- Community 120
- Community 121
- Community 122
- Community 123
- Community 124
- Community 125
- Community 126
- Community 127
- Community 128
- Community 129

## God Nodes (most connected - your core abstractions)
1. `Language` - 172 edges
2. `TvShow` - 119 edges
3. `Movie` - 106 edges
4. `OverseerrClient` - 96 edges
5. `TvShowRequest` - 90 edges
6. `ChatBot` - 82 edges
7. `MovieRequest` - 72 edges
8. `MusicArtist` - 64 edges
9. `OmbiClient` - 63 edges
10. `TvSeason` - 60 edges

## Surprising Connections (you probably didn't know these)
- `$c()` --indirect_call--> `V()`  [INFERRED]
  Requestrr.WebApi/ClientApp/src/assets/vendor/@fortawesome/fontawesome-free/js/all.min.js → Requestrr.WebApi/ClientApp/src/assets/vendor/@fortawesome/fontawesome-free/js/fontawesome.min.js
- `Lidarr()` --calls--> `LidarrCategoryList()`  [EXTRACTED]
  Requestrr.WebApi/ClientApp/src/components/DownloadClients/Lidarr/Lidarr.jsx → Requestrr.WebApi/ClientApp/src/components/DownloadClients/Lidarr/LidarrCategoryList.jsx
- `Lidarr()` --calls--> `testLidarrSettings()`  [EXTRACTED]
  Requestrr.WebApi/ClientApp/src/components/DownloadClients/Lidarr/Lidarr.jsx → Requestrr.WebApi/ClientApp/src/store/actions/LidarrClientActions.jsx
- `Music()` --calls--> `Lidarr()`  [EXTRACTED]
  Requestrr.WebApi/ClientApp/src/views/Music.jsx → Requestrr.WebApi/ClientApp/src/components/DownloadClients/Lidarr/Lidarr.jsx
- `LidarrCategory()` --calls--> `Dropdown()`  [EXTRACTED]
  Requestrr.WebApi/ClientApp/src/components/DownloadClients/Lidarr/LidarrCategory.jsx → Requestrr.WebApi/ClientApp/src/components/Inputs/Dropdown.jsx

## Import Cycles
- None detected.

## Communities (137 total, 20 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.01
Nodes (169): Language, DiscordCommandAvailableButton, DiscordCommandHelp, DiscordCommandHelpMessage, DiscordCommandHelpRequestDescription, DiscordCommandHelpRequestName, DiscordCommandIssueButton, DiscordCommandIssueCreatedBy (+161 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (33): DiscordTvShowUserInterface, DisabledTvShowNotificationWorkflow, ITvShowUserInterface, AllTvSeasons, FutureTvSeasons, NormalTvSeason, RequestedState, Full (+25 more)

### Community 2 - "Community 2"
Cohesion: 0.09
Nodes (14): ITvShowIssueSearcher, IssueTypes, ITvShowSearcher, SearchedTvShow, Banner, FirstAired, TheTvDbId, Title (+6 more)

### Community 3 - "Community 3"
Cohesion: 0.08
Nodes (19): OverseerrClient, BaseURL, IssueTypes, JSONAllUserQuery, Results, JSONDownloadClient, ID, Name (+11 more)

### Community 4 - "Community 4"
Cohesion: 0.06
Nodes (32): LoggingSettingsProvider, IRequestLogger, RequestLogEntry, Category, Details, LogType, Reason, RequestId (+24 more)

### Community 5 - "Community 5"
Cohesion: 0.07
Nodes (54): Ac(), bc(), $c(), Cc(), cl(), D(), dc(), Fc() (+46 more)

### Community 6 - "Community 6"
Cohesion: 0.07
Nodes (30): OmbiClient, BaseURL, IssueTypes, JSONIssueCategorie, CategorieName, Id, JSONMovie, approved (+22 more)

### Community 7 - "Community 7"
Cohesion: 0.07
Nodes (30): SonarrClientV4, JSONEpisode, episodeNumber, hasFile, id, monitored, seasonNumber, JSONImage (+22 more)

### Community 8 - "Community 8"
Cohesion: 0.09
Nodes (6): Requestrr.WebApi.RequestrrBot.TvShows, Requestrr.WebApi.RequestrrBot.Movies, Requestrr.WebApi.RequestrrBot.TvShows.SeasonsRequestWorkflows, Requestrr.WebApi.RequestrrBot.Music, Requestrr.WebApi.RequestrrBot.Notifications.Movies, TvShowsRestrictions

### Community 9 - "Community 9"
Cohesion: 0.09
Nodes (29): react-router-dom, Footer(), AuthFooter(), UserHeader(), AuthNavbar(), Sidebar(), Admin(), Auth() (+21 more)

### Community 10 - "Community 10"
Cohesion: 0.09
Nodes (26): SonarrClientV3, JSONEpisode, episodeNumber, hasFile, id, monitored, seasonNumber, JSONImage (+18 more)

### Community 11 - "Community 11"
Cohesion: 0.14
Nodes (9): Requestrr.WebApi.RequestrrBot.Locale, Requestrr.WebApi.RequestrrBot.Notifications.TvShows, Requestrr.WebApi.RequestrrBot.Notifications.Music, Requestrr.WebApi.RequestrrBot.Approvals, Requestrr.WebApi.RequestrrBot.Notifications, Requestrr.WebApi.RequestrrBot.ChatClients.Discord, Requestrr.WebApi.RequestrrBot.Logging, DiscordConstants (+1 more)

### Community 12 - "Community 12"
Cohesion: 0.10
Nodes (14): DiscordMovieUserInterface, Movie, Available, DownloadClientId, EmbyUrl, MediaUrl, Overview, PlexUrl (+6 more)

### Community 13 - "Community 13"
Cohesion: 0.12
Nodes (23): SonarrClient, JSONProfile, id, name, JSONRootPath, id, path, JSONTag (+15 more)

### Community 14 - "Community 14"
Cohesion: 0.13
Nodes (3): LanguageExtensions, ChannelMusicNotifier, ChannelTvShowNotifier

### Community 15 - "Community 15"
Cohesion: 0.10
Nodes (23): SonarrClientV2, BaseURL, JSONEpisode, episodeNumber, hasFile, id, monitored, seasonNumber (+15 more)

### Community 17 - "Community 17"
Cohesion: 0.08
Nodes (5): Requestrr.WebApi.Controllers.ChatClients, Requestrr.WebApi.Controllers.Configuration, Requestrr.WebApi.RequestrrBot, Requestrr.WebApi, Requestrr.WebApi.Controllers.Logging

### Community 18 - "Community 18"
Cohesion: 0.11
Nodes (15): DiscordMusicUserInterface, IMusicUserInterface, MusicArtist, ArtistId, ArtistName, Available, DownloadClientId, EmbyUrl (+7 more)

### Community 19 - "Community 19"
Cohesion: 0.08
Nodes (27): RadarrClientV3, BaseURL, JSONImage, coverType, remoteUrl, url, JSONMovie, downloaded (+19 more)

### Community 20 - "Community 20"
Cohesion: 0.08
Nodes (6): Requestrr.WebApi.Controllers.DownloadClients.Lidarr, Requestrr.WebApi.Controllers.DownloadClients.Sonarr, Requestrr.WebApi.Controllers.DownloadClients.Ombi, Requestrr.WebApi.Controllers.Authentication, Requestrr.WebApi.Controllers.DownloadClients.Overseerr, Requestrr.WebApi.Controllers.DownloadClients.Radarr

### Community 21 - "Community 21"
Cohesion: 0.11
Nodes (21): RadarrClient, JSONProfile, id, name, JSONRootPath, id, path, JSONTag (+13 more)

### Community 22 - "Community 22"
Cohesion: 0.11
Nodes (12): RequestApprovalMessageReference, ChannelId, IsAdmin, IsDirectMessage, MessageId, RequestApprovalRecord, CreatedAt, Messages (+4 more)

### Community 23 - "Community 23"
Cohesion: 0.13
Nodes (8): DownloadClientsSettingsRepository, MoviesSettings, Client, NotificationsFile, FilePath, TvShowsSettings, Client, Restrictions

### Community 24 - "Community 24"
Cohesion: 0.09
Nodes (16): AuthenticationController, AuthenticationSettingsRepository, ChangePasswordModel, ExistingPassword, NewPassword, NewPasswordConfirmation, LoginModel, Password (+8 more)

### Community 25 - "Community 25"
Cohesion: 0.13
Nodes (21): LidarrClient, JSONProfile, id, name, JSONRootPath, id, path, JSONTag (+13 more)

### Community 26 - "Community 26"
Cohesion: 0.28
Nodes (17): react, react-dropdown-select, react-loader-spinner, react-redux, reactstrap, Lidarr(), OverseerrTvShow(), OverseerrTvShowCategory() (+9 more)

### Community 27 - "Community 27"
Cohesion: 0.17
Nodes (10): Requestrr.WebApi.RequestrrBot.DownloadClients.Ombi, Requestrr.WebApi.config, Requestrr.WebApi.RequestrrBot.DownloadClients.Lidarr, Requestrr.WebApi.Controllers.DownloadClients, Requestrr.WebApi.RequestrrBot.DownloadClients, Requestrr.WebApi.RequestrrBot.DownloadClients.Radarr, Requestrr.WebApi.RequestrrBot.Extensions, Requestrr.WebApi.RequestrrBot.DownloadClients.Sonarr (+2 more)

### Community 28 - "Community 28"
Cohesion: 0.15
Nodes (12): DiscordSettingsProvider, LidarrSettingsProvider, OmbiSettings, OmbiSettingsProvider, OverseerrSettings, OverseerrSettingsProvider, RadarrSettingsProvider, SonarrSettings (+4 more)

### Community 29 - "Community 29"
Cohesion: 0.13
Nodes (29): LidarrCategory(), LidarrCategoryList(), addLidarrCategory(), isLoadingLidarrMetadataProfiles(), isLoadingLidarrPaths(), isLoadingLidarrProfiles(), isLoadingLidarrTags(), LIDARR_LOAD_METADATA_PROFILES (+21 more)

### Community 30 - "Community 30"
Cohesion: 0.13
Nodes (27): OverseerrMovie(), OverseerrMovieCategory(), OverseerrMovieCategoryList(), OVERSEERR_SET_CLIENT, setOverseerrClient(), addOverseerrMovieCategory(), isLoadingRadarrServiceSettings(), loadRadarrServiceSettings() (+19 more)

### Community 31 - "Community 31"
Cohesion: 0.17
Nodes (5): IMovieUserInterface, MovieIssueWorkflow, MovieRequest, CategoryId, User

### Community 32 - "Community 32"
Cohesion: 0.10
Nodes (7): ChannelMovieNotifier, IMovieNotifier, MovieNotificationEngine, PrivateMessageMovieNotifier, ITvShowNotifier, PrivateMessageTvShowNotifier, TvShowNotificationEngine

### Community 33 - "Community 33"
Cohesion: 0.11
Nodes (21): combinedMovieClientsReducer(), combinedMusicClientsReducer(), combinedTvShowsClientsReducer(), root, store, GET_SETTINGS, getSettings(), save() (+13 more)

### Community 34 - "Community 34"
Cohesion: 0.13
Nodes (28): addSonarrCategory(), isLoadingSonarrLanguages(), isLoadingSonarrPaths(), isLoadingSonarrProfiles(), isLoadingSonarrTags(), loadSonarrLanguages(), loadSonarrProfiles(), loadSonarrRootPaths() (+20 more)

### Community 35 - "Community 35"
Cohesion: 0.07
Nodes (26): ChatClientsController, ChatClientsSettingsModel, AutomaticallyNotifyRequesters, AutomaticallyPurgeCommandMessages, AvailableLanguages, BotToken, Client, ClientId (+18 more)

### Community 36 - "Community 36"
Cohesion: 0.22
Nodes (3): Requestrr.WebApi.Extensions, HttpResponseMessageExtensions, LanguageTokens

### Community 37 - "Community 37"
Cohesion: 0.15
Nodes (25): RadarrCategory(), RadarrCategoryList(), addRadarrCategory(), isLoadingRadarrPaths(), isLoadingRadarrProfiles(), isLoadingRadarrTags(), loadRadarrProfiles(), loadRadarrRootPaths() (+17 more)

### Community 38 - "Community 38"
Cohesion: 0.07
Nodes (28): MovieSettingsModel, Client, Ombi, OtherCategories, Overseerr, Radarr, OmbiMovieSettings, UseMovieIssue (+20 more)

### Community 39 - "Community 39"
Cohesion: 0.10
Nodes (20): SonarrClientController, SonarrLanguage, Id, Name, SonarrPath, Id, Path, SonarrProfile (+12 more)

### Community 40 - "Community 40"
Cohesion: 0.07
Nodes (27): DiscordSettings, AutomaticallyNotifyRequesters, AutomaticallyPurgeCommandMessages, BotToken, ClientID, EnableRequestsThroughDirectMessages, MonitoredChannels, MovieDownloadClient (+19 more)

### Community 41 - "Community 41"
Cohesion: 0.07
Nodes (28): JSONMusicArtist, Added, ArtistMetadataId, ArtistName, ArtistType, Disambiguation, DiscogsId, Ended (+20 more)

### Community 42 - "Community 42"
Cohesion: 0.07
Nodes (26): JSONLink, Name, Url, JSONMusicAlbum, AlbumType, AnyReleaseOk, Artist, ArtistId (+18 more)

### Community 43 - "Community 43"
Cohesion: 0.13
Nodes (17): LidarrClientController, LidarrPath, Id, Path, LidarrProfile, Id, Name, LidarrTag (+9 more)

### Community 44 - "Community 44"
Cohesion: 0.08
Nodes (25): OmbiTVSettings, UseTVIssue, SaveSonarrSettingsModel, Restrictions, SonarrSettingsCategory, Id, LanguageId, Name (+17 more)

### Community 45 - "Community 45"
Cohesion: 0.18
Nodes (10): ITvShowNotificationWorkflow, ITvShowRequester, TvShowRequestResult, IsPending, RequestId, TvShow, WasDenied, AllSeasonsRequestingWorkflow (+2 more)

### Community 46 - "Community 46"
Cohesion: 0.11
Nodes (17): RadarrClientController, RadarrPath, Id, Path, RadarrProfile, Id, Name, RadarrTag (+9 more)

### Community 47 - "Community 47"
Cohesion: 0.08
Nodes (24): LidarrCategory, Id, MetadataProfileId, Name, ProfileId, RootFolder, Tags, RadarrCategory (+16 more)

### Community 48 - "Community 48"
Cohesion: 0.08
Nodes (23): JSONTvEpisode, available, episodeNumber, requested, JSONTvSeason, episodes, seasonNumber, JSONTvShow (+15 more)

### Community 49 - "Community 49"
Cohesion: 0.09
Nodes (23): ChatClientsSettings, Discord, Language, DiscordSettings, AutomaticallyNotifyRequesters, AutomaticallyPurgeCommandMessages, BotToken, ClientId (+15 more)

### Community 50 - "Community 50"
Cohesion: 0.13
Nodes (6): DisabledMusicNotificationWorkflow, IMusicNotificationWorkflow, MusicUserRequester, UserId, Username, MusicWorkflowFactory

### Community 51 - "Community 51"
Cohesion: 0.17
Nodes (8): LidarrClientV1, BaseURL, JSONImage, CoverType, Extension, RemoteUrl, Url, _lidarrSettings

### Community 52 - "Community 52"
Cohesion: 0.17
Nodes (7): FutureSeasonsNotification, SeasonNotification, TvShowNotification, SeasonNumber, TvShowId, UserId, TvShowNotificationsRepository

### Community 53 - "Community 53"
Cohesion: 0.10
Nodes (9): ApplicationSettings, BaseUrl, DisableAuthentication, Port, BotClientSettingsProvider, ChatClientsSettingsProvider, ApplicationSettingsProvider, DownloadClientsSettingsProvider (+1 more)

### Community 54 - "Community 54"
Cohesion: 0.20
Nodes (8): IMovieNotificationWorkflow, IMovieRequester, IMovieSearcher, MovieRequestingWorkflow, MovieUserRequester, UserId, Username, MovieWorkflowFactory

### Community 55 - "Community 55"
Cohesion: 0.12
Nodes (15): OmbiClientController, OmbiSettingsModel, ApiUsername, SaveOmbiMoviesSettingsModel, UseMovieIssue, SaveOmbiTvShowsSettingsModel, Restrictions, UseTVIssue (+7 more)

### Community 56 - "Community 56"
Cohesion: 0.17
Nodes (16): saveOverseerrTvShowClient(), saveSonarrClient(), GET_SETTINGS, getSettings(), saveDisabledClient(), saveOmbiClient(), saveOverseerrClient(), SET_DISABLED_CLIENT (+8 more)

### Community 57 - "Community 57"
Cohesion: 0.10
Nodes (21): JSONLanguageProfile, ID, Name, JSONProfile, ID, Name, JSONRadarrClientDetails, Profiles (+13 more)

### Community 58 - "Community 58"
Cohesion: 0.10
Nodes (21): Permission, ADMIN, AUTO_APPROVE, AUTO_APPROVE_4K, AUTO_APPROVE_4K_MOVIE, AUTO_APPROVE_4K_TV, AUTO_APPROVE_MOVIE, AUTO_APPROVE_TV (+13 more)

### Community 59 - "Community 59"
Cohesion: 0.13
Nodes (11): ApplicationSettingsController, ApplicationSettingsModel, BaseUrl, DisableAuthentication, Port, ApplicationSettingsRepository, MovieDownloadClientController, MusicDownloadClientController (+3 more)

### Community 60 - "Community 60"
Cohesion: 0.19
Nodes (16): Ombi(), Radarr(), GET_SETTINGS, getSettings(), saveDisabledClient(), saveOmbiClient(), SET_DISABLED_CLIENT, SET_OMBI_CLIENT (+8 more)

### Community 61 - "Community 61"
Cohesion: 0.10
Nodes (20): JSONExternalIds, TvdbId, JSONMedia, ExternalIds, FirstAirDate, Id, InProduction, MediaInfo (+12 more)

### Community 62 - "Community 62"
Cohesion: 0.10
Nodes (20): MediaInfo, CreatedAt, DownloadStatus, DownloadStatus4k, Id, ImdbId, MediaAddedAt, MediaTypeValue (+12 more)

### Community 63 - "Community 63"
Cohesion: 0.16
Nodes (7): IMusicNotifier, MusicNotificationEngine, MusicNotificationsRepository, Notification, MusicArtistId, UserId, PrivateMessageMusicNotifier

### Community 64 - "Community 64"
Cohesion: 0.12
Nodes (14): OverseerrClientController, OverseerrSettingsModel, ApiKey, Hostname, Port, UseSSL, Version, SaveOverseerrMoviesSettingsModel (+6 more)

### Community 65 - "Community 65"
Cohesion: 0.18
Nodes (4): TvShowUserRequester, UserId, Username, TvShowWorkflowFactory

### Community 66 - "Community 66"
Cohesion: 0.26
Nodes (5): IMusicSearcher, MusicRequest, CategoryId, User, MusicRequestingWorkflow

### Community 67 - "Community 67"
Cohesion: 0.11
Nodes (19): JSONMedia, MediumFormat, mediumName, MediumNumber, JSONReleases, AlbumId, Country, Disambiguation (+11 more)

### Community 68 - "Community 68"
Cohesion: 0.11
Nodes (19): JSONClaim, enabled, value, JSONOmbiUser, alias, AutoApproveMovies, AutoApproveTv, CanRequestMovie (+11 more)

### Community 69 - "Community 69"
Cohesion: 0.21
Nodes (6): RadarrClientV2, BaseURL, JSONImage, coverType, url, RadarrSettings

### Community 70 - "Community 70"
Cohesion: 0.13
Nodes (16): LidarrSettingsCategory, Id, MetadataProfileId, Name, ProfileId, RootFolder, Tags, LidarrSettingsModel (+8 more)

### Community 71 - "Community 71"
Cohesion: 0.12
Nodes (5): IServiceProviderExtensions, Startup, Configuration, ServerFeatures, Services

### Community 72 - "Community 72"
Cohesion: 0.13
Nodes (14): net10.0, DSharpPlus (4.5.3), DSharpPlus.CommandsNext (4.5.3), DSharpPlus.Interactivity (4.5.3), DSharpPlus.SlashCommands (4.5.3), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.15), Microsoft.AspNetCore.Mvc.NewtonsoftJson (6.0.33), Microsoft.AspNetCore.SpaServices.Extensions (10.0.15) (+6 more)

### Community 73 - "Community 73"
Cohesion: 0.13
Nodes (15): TvMazeSearchedTvShow, Show, TvMazeShowExternals, thetvdb, TvMazeShowImages, original, TvMazeTvShow, externals (+7 more)

### Community 74 - "Community 74"
Cohesion: 0.13
Nodes (15): TvMazeSearchedTvShow, Show, TvMazeShowExternals, thetvdb, TvMazeShowImages, original, TvMazeTvShow, externals (+7 more)

### Community 75 - "Community 75"
Cohesion: 0.13
Nodes (15): TvMazeSearchedTvShow, Show, TvMazeShowExternals, thetvdb, TvMazeShowImages, original, TvMazeTvShow, externals (+7 more)

### Community 77 - "Community 77"
Cohesion: 0.40
Nodes (6): SlashCommandBuilder, Category, Id, Name, CommandList, TempFolder

### Community 78 - "Community 78"
Cohesion: 0.14
Nodes (14): JSONRequest, ID, ModifiedBy, Seasons, Status, StatusValue, Type, JSONUserResult (+6 more)

### Community 79 - "Community 79"
Cohesion: 0.14
Nodes (14): JSONMovie, downloaded, id, images, inCinemas, monitored, movieFile, overview (+6 more)

### Community 80 - "Community 80"
Cohesion: 0.17
Nodes (5): DiscordPingWorkFlow, RequireChannelsAttribute, ChannelIds, RequireRolesAttribute, RolesIds

### Community 81 - "Community 81"
Cohesion: 0.15
Nodes (13): bootstrap, react-datetime, sass, dependencies, bootstrap@4.6.2, react@18.2.0, react-datetime@3.2.0, react-dropdown-select@4.11.0 (+5 more)

### Community 82 - "Community 82"
Cohesion: 0.18
Nodes (9): TestOverseerrSettingsModel, ApiKey, DefaultApiUserID, Hostname, Port, UseSSL, Version, SonarrServiceSettings (+1 more)

### Community 83 - "Community 83"
Cohesion: 0.21
Nodes (9): TheMovieDb, MovieReleaseDate, release_date, type, MovieReleaseDetails, iso_3166_1, release_dates, MovieReleaseDetailsResult (+1 more)

### Community 84 - "Community 84"
Cohesion: 0.17
Nodes (11): context, dockerfile, network, build, container_name, dns, ports, restart (+3 more)

### Community 85 - "Community 85"
Cohesion: 0.26
Nodes (6): Program, SettingsFile, CommandLineSettings, FilePath, SettingPath, SettingsFolder

### Community 86 - "Community 86"
Cohesion: 0.17
Nodes (11): react-app, author, browserslist, description, eslintConfig, extends, homepage, license (+3 more)

### Community 87 - "Community 87"
Cohesion: 0.33
Nodes (9): GET_SETTINGS, getLogs(), getLogStats(), getSettings(), saveSettings(), setSettings(), LoggingReducer(), Logs() (+1 more)

### Community 88 - "Community 88"
Cohesion: 0.17
Nodes (12): OverseerrTvShowCategory, Id, Is4K, LanguageProfileId, Name, ProfileId, RootFolder, ServiceId (+4 more)

### Community 89 - "Community 89"
Cohesion: 0.20
Nodes (11): RadarrService, Id, Name, Profiles, RootPaths, Tags, RadarrServiceSettings, RadarrServices (+3 more)

### Community 90 - "Community 90"
Cohesion: 0.17
Nodes (12): OverseerrTvShowCategory, Id, Is4K, LanguageProfileId, Name, ProfileId, RootFolder, ServiceId (+4 more)

### Community 91 - "Community 91"
Cohesion: 0.30
Nodes (4): MovieNotificationsRepository, Notification, MovieId, UserId

### Community 92 - "Community 92"
Cohesion: 0.27
Nodes (4): RequesterTagHelper, JSONLanguageProfile, id, name

### Community 93 - "Community 93"
Cohesion: 0.35
Nodes (8): saveLidarrClient(), GET_SETTINGS, getSettings(), saveDisabledClient(), SET_DISABLED_CLIENT, setDisabledClient(), setSettings(), Music()

### Community 94 - "Community 94"
Cohesion: 0.18
Nodes (11): OverseerrMovieCategory, Id, Is4K, Name, ProfileId, RootFolder, ServiceId, Tags (+3 more)

### Community 95 - "Community 95"
Cohesion: 0.35
Nodes (4): MovieDetails, InTheatersDate, PhysicalReleaseDate, PhysicalReleaseName

### Community 96 - "Community 96"
Cohesion: 0.18
Nodes (10): OmbiSettings, ApiKey, ApiUsername, BaseUrl, Hostname, Port, UseMovieIssue, UseSSL (+2 more)

### Community 97 - "Community 97"
Cohesion: 0.18
Nodes (11): OverseerrMovieCategory, Id, Is4K, Name, ProfileId, RootFolder, ServiceId, Tags (+3 more)

### Community 99 - "Community 99"
Cohesion: 0.20
Nodes (9): container_name, hostname, image, ports, restart, volumes, services, requestrr (+1 more)

### Community 101 - "Community 101"
Cohesion: 0.20
Nodes (10): OverseerrSettings, ApiKey, Hostname, Movies, Port, TvShows, UseMovieIssue, UseSSL (+2 more)

### Community 102 - "Community 102"
Cohesion: 0.24
Nodes (4): MovieRequestResult, IsPending, RequestId, WasDenied

### Community 104 - "Community 104"
Cohesion: 0.22
Nodes (9): scripts, build, compile-sass, eject, install:clean, map-sass, minify-sass, start (+1 more)

### Community 105 - "Community 105"
Cohesion: 0.25
Nodes (7): background_color, display, icons, name, short_name, start_url, theme_color

### Community 106 - "Community 106"
Cohesion: 0.25
Nodes (5): AuthenticationSettings, Password, PrivateKey, Username, AuthenticationSettingsProvider

### Community 107 - "Community 107"
Cohesion: 0.25
Nodes (7): MediaType, MediaType, MediaTypes, MOVIE, NOT_SUPPORTED, TV, MediaTypesConverter

### Community 108 - "Community 108"
Cohesion: 0.25
Nodes (7): OverseerrTestSettings, ApiKey, DefaultApiUserId, Hostname, Port, UseSSL, Version

### Community 109 - "Community 109"
Cohesion: 0.29
Nodes (6): TvSeasonsSelection, IsCancelled, SelectedSeason, TvShowSelection, IsCancelled, SelectedTvShow

### Community 110 - "Community 110"
Cohesion: 0.29
Nodes (7): @types/react, typescript, @typescript-eslint/parser, devDependencies, @types/react@18.2.45, typescript@4.9.5, @typescript-eslint/parser@5.62.0

### Community 111 - "Community 111"
Cohesion: 0.29
Nodes (7): JSONStatistics, AlbumCount, PercentOfTracks, SizeOnDisk, TotalTrackCount, TrackCount, TrackFileCount

### Community 112 - "Community 112"
Cohesion: 0.29
Nodes (7): JSONTvSeason, ID, SeasonNumber, Status, Status4k, Status4kValue, StatusValue

### Community 113 - "Community 113"
Cohesion: 0.29
Nodes (7): SonarrService, Id, LanguageProfiles, Name, Profiles, RootPaths, Tags

### Community 114 - "Community 114"
Cohesion: 0.29
Nodes (7): CommandType, IssueMovie, IssueTv, Misc, Movie, Music, Tv

### Community 115 - "Community 115"
Cohesion: 0.33
Nodes (6): DownloadClientsSettings, Lidarr, Ombi, Overseerr, Radarr, Sonarr

### Community 116 - "Community 116"
Cohesion: 0.53
Nodes (3): IMusicRequester, MusicRequestResult, WasDenied

### Community 117 - "Community 117"
Cohesion: 0.33
Nodes (6): MediaStatus, AVAILABLE, PARTIALLY_AVAILABLE, PENDING, PROCESSING, UNKNOWN

### Community 118 - "Community 118"
Cohesion: 0.33
Nodes (6): TheMovieDbMovie, genres, IsAnime, original_language, TheMovieDbMovieGenre, name

### Community 119 - "Community 119"
Cohesion: 0.40
Nodes (3): BotClientSettings, Client, ChatClientsSettingsRepository

### Community 121 - "Community 121"
Cohesion: 0.50
Nodes (4): RegistrationModel, Password, PasswordConfirmation, Username

### Community 123 - "Community 123"
Cohesion: 0.67
Nodes (3): JSONImage, coverType, url

## Knowledge Gaps
- **1071 isolated node(s):** `react-app`, `ExistingPassword`, `NewPassword`, `NewPasswordConfirmation`, `Username` (+1066 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1217 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ChatBot` connect `Community 16` to `Community 0`, `Community 3`, `Community 4`, `Community 6`, `Community 10`, `Community 11`, `Community 13`, `Community 14`, `Community 21`, `Community 22`, `Community 25`, `Community 28`, `Community 32`, `Community 40`, `Community 50`, `Community 52`, `Community 54`, `Community 63`, `Community 65`, `Community 71`, `Community 83`, `Community 91`, `Community 100`?**
  _High betweenness centrality (0.113) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `TvShow` (e.g. with `OmbiClient.Convert()` and `OverseerrClient.ConvertTvShow()`) actually correct?**
  _`TvShow` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `react-app`, `ExistingPassword`, `NewPassword` to the rest of the system?**
  _1071 weakly-connected nodes found - possible missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.011834319526627219 - nodes in this community are weakly interconnected._
- **Why does `Language` connect `Community 0` to `Community 16`, `Community 36`, `Community 85`, `Community 119`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `Movie` (e.g. with `OmbiClient.Convert()` and `OverseerrClient.ConvertMovie()`) actually correct?**
  _`Movie` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.059574468085106386 - nodes in this community are weakly interconnected._