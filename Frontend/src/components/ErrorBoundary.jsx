import React from "react";
import { ErrorState } from "./ui";

/**
 * Catches render errors in one layout's page area so the shell (navigation,
 * logout) stays usable. Pass a changing `resetKey` (the pathname) so navigating
 * away clears the error.
 */
export default class ErrorBoundary extends React.Component {
  state = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error) {
    // Reported to the console only; never rendered, since messages can be internal.
    console.error("Page crashed:", error);
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorState
          title="This page hit a problem"
          message="Your data is safe. Try again, or use the navigation to go somewhere else."
          onRetry={() => this.setState({ error: null })}
        />
      );
    }
    return this.props.children;
  }
}
