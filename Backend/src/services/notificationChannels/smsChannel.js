// Placeholder until the SMS channel is implemented; keeps the old behaviour.
const smsChannel = {
  name: "SMS",
  async send(notification) {
    throw new Error(`Channel ${notification.channel} is not implemented yet`);
  },
};

export default smsChannel;
