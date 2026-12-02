export function createAutomotiveNetworkStatusObserver({
    apiBaseURL,
    onChange,
}) {
    const apiPrefix = `${apiBaseURL}/`;
    let latestRequestId = 0;
    let currentIssue = null;

    return ({ requestId, status, url }) => {
        if (!url.startsWith(apiPrefix) || requestId <= latestRequestId) {
            return;
        }

        let issue;
        if (status === null) {
            issue = 'connection';
        } else if (status >= 500 && status < 600) {
            issue = 'service';
        } else if (status >= 200 && status < 400) {
            issue = null;
        } else {
            return;
        }

        latestRequestId = requestId;
        if (issue !== currentIssue) {
            currentIssue = issue;
            onChange(issue);
        }
    };
}
