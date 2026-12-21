import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import SosEmergencyHub from '../src/components/SosEmergencyHub';
import {SOS_TEAM_SCOPE, SOS_TOPICS} from '../src/domain/sosTopics';

// The team answers messages; it is not an emergency service and not on call 24/7.
const overclaim = /дежурн|координатор|круглосуточ|24\/7|on-duty|dispatch|coordinator|on-island/i;
const noop = () => {};
const render = (topic: typeof SOS_TOPICS[number]['id']) => renderToStaticMarkup(createElement(SosEmergencyHub, {
  selectedTopicId: topic, onSelectTopic: noop, onBackHome: noop, destinationId: 'phuket', destinationName: 'Phuket',
  isAuthenticated: false, userName: '', userPhone: '', myRequests: [], onRequireAuth: noop,
  onSubmitEmergency: async () => {}, onCancelRequest: async () => {},
}));

test('SOS topics promise advice and contacts, never a duty dispatcher', () => {
  for (const topic of SOS_TOPICS) {
    const copy = [...topic.stepsRu, ...topic.stepsEn, topic.whatsappRu, topic.whatsappEn].join(' ');
    assert.doesNotMatch(copy, overclaim, topic.id);
  }
});

test('SOS page says what the team is not and offers WhatsApp, Telegram and a call', () => {
  for (const topic of SOS_TOPICS) {
    const html = render(topic.id);
    assert.doesNotMatch(html.replace(/<[^>]+>/g, ' ').replace(SOS_TEAM_SCOPE.notRu, ''), overclaim, topic.id);
    assert.ok(html.includes(SOS_TEAM_SCOPE.notRu));
    assert.ok(html.includes('data-sos-team') && html.split('data-team-contact').length === 2, 'one team block');
    assert.ok(html.includes('https://wa.me/66954243332?text='));
    assert.ok(html.includes('https://t.me/pavel_ignatev_phuket?text='));
    assert.ok(html.includes('tel:+66954243332'));
    assert.ok(html.includes(`tel:${topic.hotline}`));
  }
});
