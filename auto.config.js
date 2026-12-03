const npmOptions = {
	exact: true,
	forcePublish: true,
	subPackageChangelogs: false,
	monorepoChangelog: false,
	setRcToken: false,
};

module.exports = function rc() {
	return {
		plugins: [
			["npm", npmOptions],
			[
				"omit-release-notes",
				{
					labels: "skip-changelog",
				},
			],
			"released",
			"first-time-contributor",
		],
		author: {
			name: "github-actions[bot]",
			email: "github-actions[bot]@users.noreply.github.com",
		},
	};
};
