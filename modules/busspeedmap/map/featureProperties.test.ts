import { describe, expect, it } from 'vitest';
import { layerFieldNames } from './featureProperties';

describe('layerFieldNames', () => {
  it("lists the named layer's fields from tippecanoe's metadata", () => {
    const metadata = {
      vector_layers: [
        { id: 'dwells', fields: { stop_id: 'String' } },
        { id: 'segments', fields: { route_id: 'String', p50_speed_mph: 'Number' } },
      ],
    };
    expect(layerFieldNames(metadata, 'segments')).toEqual(['route_id', 'p50_speed_mph']);
  });

  it('is empty for metadata without the layer, or without vector_layers', () => {
    expect(layerFieldNames({ vector_layers: [{ id: 'dwells', fields: {} }] }, 'segments')).toEqual(
      []
    );
    expect(layerFieldNames({}, 'segments')).toEqual([]);
    expect(layerFieldNames(undefined, 'segments')).toEqual([]);
  });
});
